const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

const { parseFile, parseHL7String } = require('../parsers/fileParser');
const { convertToFHIR, applyMapping } = require('../converters/fhirConverter');
const llmService = require('../llm/llmService');
const logger = require('../utils/logger');

// File upload setup
const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    cb(null, `${uuidv4()}${path.extname(file.originalname)}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.csv', '.xlsx', '.xls', '.xml', '.json', '.hl7', '.txt'];
    if (allowed.includes(path.extname(file.originalname).toLowerCase())) cb(null, true);
    else cb(new Error(`File type not supported. Allowed: ${allowed.join(', ')}`));
  }
});

/**
 * POST /api/convert/file
 * Upload a file and convert to FHIR bundle
 */
router.post('/file', upload.single('file'), async (req, res, next) => {
  const filePath = req.file?.path;
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const { useCase = 'claim', useLLM = 'true', validateWithLLM = 'false', customMapping } = req.body;

    // 1. Parse file
    const parsed = await parseFile(filePath);
    logger.info(`Parsed ${parsed.totalRows} rows from ${parsed.format} file`);

    // 2. Determine field mapping
    let fieldMapping;
    if (customMapping) {
      fieldMapping = JSON.parse(customMapping);
    } else if (useLLM === 'true') {
      fieldMapping = await llmService.inferSchemaMapping(parsed.headers, parsed.rows[0]);
    } else {
      fieldMapping = llmService._ruleBasedMapping(parsed.headers);
    }

    // 3. Apply mapping to all rows
    const mappedRows = parsed.rows.map(row => applyMapping(row, fieldMapping));

    // 4. Convert to FHIR
    const bundles = await convertToFHIR(mappedRows, useCase, {
      validateWithLLM: validateWithLLM === 'true'
    });

    // Cleanup uploaded file
    fs.unlink(filePath, () => {});

    res.json({
      success: true,
      useCase,
      format: parsed.format,
      totalRecords: parsed.totalRows,
      bundlesGenerated: bundles.length,
      fieldMapping,
      bundles
    });

  } catch (error) {
    if (filePath) fs.unlink(filePath, () => {});
    next(error);
  }
});

/**
 * POST /api/convert/json
 * Convert structured JSON data directly
 */
router.post('/json', async (req, res, next) => {
  try {
    const { data, useCase = 'claim', fieldMapping, validateWithLLM = false } = req.body;

    if (!data) return res.status(400).json({ error: 'data field is required' });

    const records = Array.isArray(data) ? data : [data];

    let mappedRecords = records;
    if (fieldMapping) {
      mappedRecords = records.map(row => applyMapping(row, fieldMapping));
    }

    const bundles = await convertToFHIR(mappedRecords, useCase, { validateWithLLM });

    res.json({
      success: true,
      useCase,
      totalRecords: records.length,
      bundlesGenerated: bundles.length,
      bundles
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/convert/hl7
 * Convert HL7 v2.x message text
 */
router.post('/hl7', async (req, res, next) => {
  try {
    const { message, useCase = 'claim' } = req.body;
    if (!message) return res.status(400).json({ error: 'message field is required' });

    const parsed = parseHL7String(message);
    const bundles = await convertToFHIR(parsed.rows, useCase);

    res.json({
      success: true,
      useCase,
      format: 'hl7',
      hl7Segments: parsed.hl7Segments,
      bundles
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/convert/freetext
 * Convert free text using LLM extraction
 */
router.post('/freetext', async (req, res, next) => {
  try {
    const { text, useCase = 'claim' } = req.body;
    if (!text) return res.status(400).json({ error: 'text field is required' });

    const extractedData = await llmService.extractFromFreeText(text, useCase);
    if (!extractedData || Object.keys(extractedData).length === 0) {
      return res.status(422).json({ error: 'Could not extract structured data from text. Please ensure LLM API keys are configured.' });
    }

    const bundles = await convertToFHIR([extractedData], useCase);

    res.json({
      success: true,
      useCase,
      format: 'freetext',
      extractedData,
      bundles
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/convert/infer-mapping
 * Get LLM-inferred field mapping for headers
 */
router.post('/infer-mapping', async (req, res, next) => {
  try {
    const { headers, sampleRow } = req.body;
    if (!headers || !Array.isArray(headers)) return res.status(400).json({ error: 'headers array is required' });

    const mapping = await llmService.inferSchemaMapping(headers, sampleRow);

    res.json({
      success: true,
      headers,
      mapping,
      masterSchema: llmService.getMasterSchema()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/convert/preview
 * Parse file and return headers + sample data without converting
 */
router.post('/preview', upload.single('file'), async (req, res, next) => {
  const filePath = req.file?.path;
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const parsed = await parseFile(filePath);
    const inferredMapping = await llmService.inferSchemaMapping(parsed.headers, parsed.rows[0]);

    fs.unlink(filePath, () => {});

    res.json({
      success: true,
      format: parsed.format,
      totalRows: parsed.totalRows,
      headers: parsed.headers,
      sampleRows: parsed.rows.slice(0, 3),
      inferredMapping,
      masterSchema: llmService.getMasterSchema()
    });
  } catch (error) {
    if (filePath) fs.unlink(filePath, () => {});
    next(error);
  }
});

module.exports = router;
