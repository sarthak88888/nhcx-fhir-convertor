// validate.js
const express = require('express');
const router = express.Router();
const llmService = require('../llm/llmService');
const logger = require('../utils/logger');

router.post('/fhir-bundle', async (req, res, next) => {
  try {
    const { bundle } = req.body;
    if (!bundle) return res.status(400).json({ error: 'bundle is required' });

    // Basic structural validation
    const structuralErrors = validateFHIRStructure(bundle);

    // LLM-assisted validation
    let llmValidation = { valid: true, errors: [], warnings: [], suggestions: [] };
    if (process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY) {
      llmValidation = await llmService.validateAndSuggest(bundle);
    }

    const isValid = structuralErrors.length === 0 && (llmValidation.errors || []).length === 0;
    res.json({
      valid: isValid,
      structuralErrors,
      llmValidation,
      resourceCount: bundle.entry?.length || 0,
      resourceTypes: [...new Set((bundle.entry || []).map(e => e.resource?.resourceType))]
    });
  } catch (error) {
    next(error);
  }
});

function validateFHIRStructure(bundle) {
  const errors = [];
  if (bundle.resourceType !== 'Bundle') errors.push('Root must be Bundle resourceType');
  if (!bundle.id) errors.push('Bundle must have id');
  if (!bundle.type) errors.push('Bundle must have type');
  if (!Array.isArray(bundle.entry)) errors.push('Bundle must have entry array');
  else {
    bundle.entry.forEach((e, i) => {
      if (!e.resource) errors.push(`Entry ${i} missing resource`);
      if (!e.resource?.resourceType) errors.push(`Entry ${i} resource missing resourceType`);
      if (!e.fullUrl) errors.push(`Entry ${i} missing fullUrl`);
    });
  }
  return errors;
}

module.exports = router;
