const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');
const logger = require('../utils/logger');

// Safe csv-parse import — works with v4 and v5
function getCSVParser() {
  try {
    return require('csv-parse/sync').parse;
  } catch (e) {
    return null; // fallback to manual parser
  }
}

function parseCSV(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const parseFn = getCSVParser();
  let records;
  if (parseFn) {
    records = parseFn(content, { columns: true, skip_empty_lines: true, trim: true, bom: true, relax_column_count: true });
  } else {
    records = manualParseCSV(content);
  }
  if (!records || records.length === 0) throw new Error('CSV is empty or invalid');
  return { headers: Object.keys(records[0]), rows: records, format: 'csv', totalRows: records.length };
}

function manualParseCSV(content) {
  const lines = content.split('\n').filter(l => l.trim());
  if (lines.length < 2) return [];
  const headers = parseCSVLine(lines[0]);
  return lines.slice(1).map(line => {
    const values = parseCSVLine(line);
    const row = {};
    headers.forEach((h, i) => { row[h.trim()] = (values[i] || '').trim(); });
    return row;
  }).filter(r => Object.values(r).some(v => v));
}

function parseCSVLine(line) {
  const result = []; let cur = ''; let inQ = false;
  for (const ch of line) {
    if (ch === '"') { inQ = !inQ; }
    else if (ch === ',' && !inQ) { result.push(cur); cur = ''; }
    else { cur += ch; }
  }
  result.push(cur);
  return result;
}

function parseExcel(filePath) {
  const wb = xlsx.readFile(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const data = xlsx.utils.sheet_to_json(ws, { defval: '', raw: false });
  if (!data.length) throw new Error('Excel sheet is empty');
  return { headers: Object.keys(data[0]), rows: data, format: 'excel', totalRows: data.length };
}

async function parseXML(filePath) {
  const xml2js = require('xml2js');
  const content = fs.readFileSync(filePath, 'utf-8');
  const result = await xml2js.parseStringPromise(content, { explicitArray: false, mergeAttrs: true, explicitRoot: false });
  const rows = [flattenObject(result)];
  return { headers: Object.keys(rows[0]), rows, format: 'xml', totalRows: rows.length };
}

function parseJSON(filePath) {
  const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  let rows = Array.isArray(data) ? data : data.records ? data.records : data.data ? (Array.isArray(data.data) ? data.data : [data.data]) : [data];
  rows = rows.map(r => flattenObject(r));
  return { headers: rows.length ? Object.keys(rows[0]) : [], rows, format: 'json', totalRows: rows.length };
}

function parseHL7(filePath) {
  return parseHL7String(fs.readFileSync(filePath, 'utf-8'));
}

function parseHL7String(content) {
  const lines = content.split(/\r?\n/).filter(s => s.trim());
  const row = {};
  let segCount = 0;

  lines.forEach(seg => {
    const f = seg.split('|');
    const type = f[0];
    segCount++;

    if (type === 'PID') {
      row.patientId = (f[3] || '').split('^')[0];
      row.patientName = hl7Name(f[5]);
      row.dob = hl7Date(f[7]);
      row.gender = f[8] || '';
      row.address = (f[11] || '').split('^').filter(Boolean).join(', ');
      row.phone = (f[13] || '').replace(/\D/g, '').slice(-10);
      row.abhaId = f[19] || '';
    } else if (type === 'IN1') {
      row.policyNumber = f[2] || '';
      row.insurerId = (f[3] || '').split('^')[0];
      row.insurerName = (f[4] || '').split('^')[0];
      row.policyStartDate = hl7Date(f[12]);
      row.policyEndDate = hl7Date(f[13]);
      row.memberId = f[36] || f[49] || '';
      row.sumInsured = f[38] || '';
      row.relationship = { '1': 'Self', '2': 'Spouse', '3': 'Child', 'SEL': 'Self', 'SPS': 'Spouse' }[f[17]] || f[17] || 'Self';
    } else if (type === 'DG1') {
      const code = (f[3] || '').split('^')[0];
      const name = (f[3] || '').split('^')[1] || f[4] || '';
      if (!row.icdCode) { row.icdCode = code; row.diagnosisName = name; }
      else { let i = 2; while (row[`icdCode${i}`]) i++; row[`icdCode${i}`] = code; row[`diagnosisName${i}`] = name; }
    } else if (type === 'PR1') {
      row.procedureCode = (f[3] || '').split('^')[0];
      row.procedureName = (f[3] || '').split('^')[1] || f[4] || '';
      row.performedDate = hl7Date(f[5]);
    } else if (type === 'PV1') {
      row.hospitalizationType = { 'E': 'Emergency', 'U': 'Urgent', 'R': 'Routine', 'I': 'In-patient', 'O': 'Out-patient' }[f[2]] || f[2] || '';
      row.admissionDate = hl7Date(f[44]);
      row.dischargeDate = hl7Date(f[45]);
    } else if (type === 'ZIN' || type === 'ZCL') {
      row.claimId = f[1] || '';
      row.claimedAmount = f[2] || '';
      row.hospitalId = f[4] || '';
      row.rohiniId = f[5] || '';
    }
  });

  return { headers: Object.keys(row), rows: [row], format: 'hl7', totalRows: 1, hl7Segments: segCount };
}

function hl7Name(s) {
  if (!s) return '';
  const p = s.split('^');
  return [p[1], p[2], p[0]].filter(Boolean).join(' ').trim();
}

function hl7Date(s) {
  if (!s || s.length < 8) return s || '';
  const d = s.replace(/\D/g, '');
  return d.length >= 8 ? `${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6,8)}` : s;
}

function flattenObject(obj, prefix = '', result = {}) {
  if (!obj || typeof obj !== 'object') { if (prefix) result[prefix] = obj; return result; }
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}_${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flattenObject(v, key, result);
    else if (Array.isArray(v)) result[key] = v.map(i => typeof i === 'object' ? JSON.stringify(i) : i).join(', ');
    else result[key] = v;
  }
  return result;
}

async function parseFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  logger.info(`Parsing: ${path.basename(filePath)} (${ext})`);
  if (ext === '.csv') return parseCSV(filePath);
  if (ext === '.xlsx' || ext === '.xls') return parseExcel(filePath);
  if (ext === '.xml') return await parseXML(filePath);
  if (ext === '.json') return parseJSON(filePath);
  if (ext === '.hl7' || ext === '.txt') return parseHL7(filePath);
  throw new Error(`Unsupported format: ${ext}`);
}

module.exports = { parseFile, parseCSV, parseExcel, parseXML, parseJSON, parseHL7, parseHL7String };
