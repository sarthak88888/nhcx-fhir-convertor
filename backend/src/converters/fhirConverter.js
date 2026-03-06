const {
  buildPatient, buildOrganization, buildCoverage,
  buildCondition, buildProcedure, buildCoverageEligibilityRequest,
  buildClaim, buildCommunication, buildBundle, makeReference
} = require('../models/fhirBuilders');
const llmService = require('../llm/llmService');
const logger = require('../utils/logger');

/**
 * Convert mapped data to FHIR bundle based on use case
 */
async function convertToFHIR(mappedData, useCase, options = {}) {
  logger.info(`Converting ${useCase} with ${mappedData.length} record(s)`);

  const bundles = [];

  for (const record of mappedData) {
    try {
      const bundle = await buildUseCaseBundle(record, useCase, options);
      bundles.push(bundle);
    } catch (err) {
      logger.error(`Error converting record: ${err.message}`);
      throw err;
    }
  }

  return bundles;
}

/**
 * Build FHIR bundle for a specific use case
 */
async function buildUseCaseBundle(data, useCase, options = {}) {
  const resources = [];

  // ─── Build Common Resources ─────────────────────────────────────────────────

  // Patient
  const patientResult = buildPatient(data);
  resources.push(patientResult);
  const patientRef = makeReference('Patient', patientResult.id, data.patientName || data.name);

  // Provider/Hospital Organization
  const providerData = {
    orgId: data.hospitalId || data.providerId,
    orgName: data.hospitalName || data.providerName || 'Hospital',
    rohiniId: data.rohiniId,
    gstin: data.gstin
  };
  const providerResult = buildOrganization(providerData, 'provider');
  resources.push(providerResult);
  const providerRef = makeReference('Organization', providerResult.id, providerData.orgName);

  // Insurer Organization
  const insurerData = {
    orgId: data.insurerId,
    orgName: data.insurerName || data.insuranceCompany || data.tpaName || 'Insurance Company',
    insurerId: data.insurerId
  };
  const insurerResult = buildOrganization(insurerData, 'insurer');
  resources.push(insurerResult);
  const insurerRef = makeReference('Organization', insurerResult.id, insurerData.orgName);

  // Coverage
  const coverageResult = buildCoverage(data, patientRef, insurerRef);
  resources.push(coverageResult);
  const coverageRef = makeReference('Coverage', coverageResult.id);

  // Conditions/Diagnoses
  const conditionRefs = [];
  const diagnoses = extractDiagnoses(data);
  for (const diag of diagnoses) {
    const condResult = buildCondition(diag, patientRef);
    resources.push(condResult);
    conditionRefs.push(makeReference('Condition', condResult.id, diag.diagnosisName));
  }

  // Procedures
  const procedureRefs = [];
  const procedures = extractProcedures(data);
  for (const proc of procedures) {
    const procResult = buildProcedure(proc, patientRef);
    resources.push(procResult);
    procedureRefs.push(makeReference('Procedure', procResult.id, proc.procedureName));
  }

  const refs = {
    patient: patientRef,
    provider: providerRef,
    insurer: insurerRef,
    coverage: coverageRef,
    conditions: conditionRefs,
    procedures: procedureRefs
  };

  // ─── Build Use-Case Specific Resources ──────────────────────────────────────

  if (useCase === 'coverage-eligibility') {
    const cerResult = buildCoverageEligibilityRequest(data, refs);
    resources.push(cerResult);

  } else if (useCase === 'claim' || useCase === 'preauth') {
    const claimData = { ...data, useCase };
    claimData.items = extractBillingItems(data);
    const claimResult = buildClaim(claimData, refs);
    resources.push(claimResult);
    refs.claim = makeReference('Claim', claimResult.id);

    // Add Communication if notes/documents present
    if (data.notes || data.message || data.attachments) {
      const commResult = buildCommunication(data, refs);
      resources.push(commResult);
    }

  } else if (useCase === 'communication') {
    const commResult = buildCommunication(data, refs);
    resources.push(commResult);
  }

  const bundle = buildBundle(useCase, resources);

  // Optional: LLM validation
  if (options.validateWithLLM && (process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY)) {
    try {
      const validation = await llmService.validateAndSuggest(bundle);
      bundle._validation = validation;
    } catch (e) {
      logger.warn('LLM validation skipped:', e.message);
    }
  }

  return bundle;
}

/**
 * Apply LLM-inferred or user-provided field mapping to raw row
 */
function applyMapping(row, mapping) {
  const mapped = {};
  for (const [sourceKey, targetKey] of Object.entries(mapping)) {
    if (targetKey && row[sourceKey] !== undefined && row[sourceKey] !== '') {
      mapped[targetKey] = row[sourceKey];
    }
  }
  return mapped;
}

/**
 * Extract diagnosis list from a mapped record
 * Supports both flat (icdCode, diagnosisName) and multi-diagnosis (diagnosis1, diagnosis2...)
 */
function extractDiagnoses(data) {
  const diagnoses = [];

  // Single diagnosis
  if (data.icdCode || data.diagnosisName) {
    diagnoses.push({
      icdCode: data.icdCode,
      diagnosisName: data.diagnosisName || data.icdCode,
      onsetDate: data.onsetDate
    });
  }

  // Multiple diagnoses: diagnosis1_code, diagnosis1_name, diagnosis2_code...
  for (let i = 1; i <= 5; i++) {
    const code = data[`diagnosis${i}Code`] || data[`icdCode${i}`];
    const name = data[`diagnosis${i}Name`] || data[`diagnosisName${i}`];
    if (code || name) {
      diagnoses.push({ icdCode: code, diagnosisName: name });
    }
  }

  return diagnoses;
}

/**
 * Extract procedure list from a mapped record
 */
function extractProcedures(data) {
  const procedures = [];

  if (data.procedureCode || data.procedureName) {
    procedures.push({
      procedureCode: data.procedureCode,
      procedureName: data.procedureName,
      performedDate: data.performedDate
    });
  }

  for (let i = 1; i <= 5; i++) {
    const code = data[`procedure${i}Code`];
    const name = data[`procedure${i}Name`];
    if (code || name) {
      procedures.push({ procedureCode: code, procedureName: name });
    }
  }

  return procedures;
}

/**
 * Extract billing line items from flat record
 */
function extractBillingItems(data) {
  const items = [];

  // Direct items array
  if (data.items && Array.isArray(data.items)) return data.items;

  // Flat item fields: item1_name, item1_quantity, item1_amount
  for (let i = 1; i <= 10; i++) {
    const name = data[`item${i}Name`] || data[`item${i}_name`] || data[`service${i}Name`];
    const amount = data[`item${i}Amount`] || data[`item${i}_amount`];
    const qty = data[`item${i}Quantity`] || 1;
    const rate = data[`item${i}Rate`] || data[`item${i}UnitPrice`];
    const code = data[`item${i}Code`];

    if (name) {
      items.push({
        description: name,
        serviceCode: code,
        quantity: qty,
        unitPrice: rate || (amount ? amount / qty : 0),
        netAmount: amount || 0
      });
    }
  }

  // Single service as item
  if (items.length === 0 && (data.serviceName || data.serviceDescription)) {
    items.push({
      description: data.serviceName || data.serviceDescription,
      quantity: 1,
      netAmount: data.serviceAmount || data.claimedAmount || 0,
      unitPrice: data.serviceAmount || data.claimedAmount || 0
    });
  }

  return items;
}

module.exports = { convertToFHIR, buildUseCaseBundle, applyMapping, extractDiagnoses, extractProcedures };
