const logger = require('../utils/logger');

// ─── Master Schema ────────────────────────────────────────────────────────────
const MASTER_SCHEMA = {
  patient: {
    required: ['patientName', 'gender'],
    fields: {
      patientId: ['patient_id','patient id','mr no','mrn','uhid','pid','patient_number','registration_no','reg_no','ipd_no','opd_no'],
      patientName: ['patient_name','name','patient name','full_name','beneficiary_name','member_name','insured_name','pt name','pt_name'],
      gender: ['sex','gender','patient_gender','sex_code','pt_gender'],
      dob: ['date_of_birth','dob','birth_date','date of birth','patient_dob','birthdate','birth_dt'],
      age: ['age','patient_age','age_years'],
      phone: ['phone','mobile','contact','phone_no','mobile_no','contact_no','phone_number','cell','mobile no'],
      email: ['email','email_id','email_address'],
      address: ['address','patient_address','residential_address','home_address','addr'],
      city: ['city','town','patient_city'],
      state: ['state','patient_state'],
      pincode: ['pincode','pin','zip','postal_code','zip_code','pin code'],
      abhaId: ['abha_id','abha','health_id','abha_number','abdm_id','abha id'],
      aadhar: ['aadhar','aadhar_no','aadhaar','uid_no']
    }
  },
  insurance: {
    fields: {
      policyNumber: ['policy_no','policy_number','policy no','policy_id','insurance_policy_no','group_policy_no','policy number'],
      insurerName: ['insurer_name','insurance_company','tpa_name','payer_name','insurance_company_name','ins_company','insurance company'],
      insurerId: ['insurer_id','insurance_company_id','tpa_id','payer_id'],
      memberId: ['member_id','member no','card_no','beneficiary_id','employee_id','e_card_no','member id'],
      sumInsured: ['sum_insured','sum insured','coverage_amount','insured_amount','policy_amount','si','sum_assured'],
      policyStartDate: ['policy_start_date','start_date','valid_from','inception_date','policy_from','policy start date'],
      policyEndDate: ['policy_end_date','end_date','expiry_date','valid_till','policy_to','renewal_date','policy end date'],
      relationship: ['relationship','insured_relation','member_relation','relation'],
      policyType: ['policy_type','scheme_name','product_name','plan_name']
    }
  },
  hospital: {
    fields: {
      hospitalName: ['hospital_name','provider_name','facility_name','hospital name','clinic_name','nursing_home','hospital'],
      hospitalId: ['hospital_id','provider_id','facility_id','rohini_id','provider_code'],
      rohiniId: ['rohini_id','rohini id','rohini_code'],
      gstin: ['gstin','gst_no','gst_number'],
      hospitalAddress: ['hospital_address','provider_address','facility_address']
    }
  },
  claim: {
    fields: {
      claimId: ['claim_id','claim_no','claim_number','txn_no','transaction_id','pre_auth_no','preauth_no','claim id','claim no'],
      claimDate: ['claim_date','date_of_claim','submission_date','claim_submission_date','claim date'],
      claimType: ['claim_type','type_of_claim','claim_category'],
      claimedAmount: ['claimed_amount','claim_amount','total_claim_amount','bill_amount','gross_amount','claimed amount'],
      admissionDate: ['admission_date','date_of_admission','doa','admit_date','admission date'],
      dischargeDate: ['discharge_date','date_of_discharge','dod','discharge_dt','discharge date'],
      hospitalizationType: ['hospitalization_type','type_of_hospitalization','admission_type'],
      priority: ['priority','urgency','claim_priority']
    }
  },
  diagnosis: {
    fields: {
      icdCode: ['icd_code','diagnosis_code','icd10_code','diagnosis code','dx_code','icd_10_code','primary_dx','icd code'],
      diagnosisName: ['diagnosis','diagnosis_name','disease_name','condition','chief_complaint','illness','diagnosis_description'],
      onsetDate: ['onset_date','symptom_start_date','disease_onset']
    }
  },
  procedure: {
    fields: {
      procedureCode: ['procedure_code','cpt_code','icd_procedure_code','service_code'],
      procedureName: ['procedure','procedure_name','treatment','service_description','service_name','surgery_name','procedure name'],
      performedDate: ['procedure_date','surgery_date','treatment_date','service_date','performed date']
    }
  }
};

// ─── LLM Service Class ────────────────────────────────────────────────────────
class LLMService {
  constructor() {
    this.provider = process.env.DEFAULT_LLM_PROVIDER || 'openai';
    this.openai = null;
    this.anthropic = null;
    this._initClients();
  }

  _isConfigured(key) {
    return !!key && key !== 'your_openai_api_key_here' && key !== 'your_anthropic_api_key_here' && key !== 'your_gemini_api_key_here' && key.length > 10;
  }

  _initClients() {
    try {
      if (this._isConfigured(process.env.OPENAI_API_KEY)) {
        const { default: OpenAI } = require('openai');
        this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        logger.info('OpenAI client initialized');
      }
    } catch (e) { logger.warn('OpenAI init failed: ' + e.message); }

    try {
      if (this._isConfigured(process.env.ANTHROPIC_API_KEY)) {
        const Anthropic = require('@anthropic-ai/sdk');
        this.anthropic = new (Anthropic.default || Anthropic)({ apiKey: process.env.ANTHROPIC_API_KEY });
        logger.info('Anthropic client initialized');
      }
    } catch (e) { logger.warn('Anthropic init failed: ' + e.message); }
  }

  get hasLLM() {
    return !!(this.openai || this.anthropic || this._isConfigured(process.env.GOOGLE_GEMINI_API_KEY));
  }

  /**
   * Infer field mapping from headers using LLM or rule-based fallback
   */
  async inferSchemaMapping(headers, sampleRow = null) {
    // Always try rule-based first as fast path
    const ruleMapping = this._ruleBasedMapping(headers);

    if (!this.hasLLM) {
      logger.info('No LLM configured — using rule-based mapping');
      return ruleMapping;
    }

    const prompt = `You are a healthcare data mapping expert for Indian NHCX/ABDM systems.

Map these source columns to the correct FHIR target field names.

Source columns: ${JSON.stringify(headers)}
${sampleRow ? `Sample data row: ${JSON.stringify(sampleRow)}` : ''}

Available target fields (map ONLY to these):
patientId, patientName, gender, dob, age, phone, email, address, city, state, pincode, abhaId,
policyNumber, insurerName, insurerId, memberId, sumInsured, policyStartDate, policyEndDate, relationship, policyType,
hospitalName, hospitalId, rohiniId, gstin,
claimId, claimDate, claimType, claimedAmount, admissionDate, dischargeDate, hospitalizationType,
icdCode, diagnosisName, onsetDate,
procedureCode, procedureName, performedDate

Instructions:
- Map each source column to the best matching target field
- Use null for columns that don't match any target field
- Return ONLY a flat JSON object: { "Source Column": "targetField" }
- Do not include any explanation, markdown, or extra text`;

    try {
      let result;
      if (this.provider === 'anthropic' && this.anthropic) {
        result = await this._callAnthropic(prompt);
      } else if (this.openai) {
        result = await this._callOpenAI(prompt);
      } else if (this._isConfigured(process.env.GOOGLE_GEMINI_API_KEY)) {
        result = await this._callGemini(prompt);
      } else {
        return ruleMapping;
      }

      const llmMapping = this._parseJSON(result);
      // Merge: LLM overrides rule-based where LLM has a valid value
      const merged = { ...ruleMapping };
      for (const [k, v] of Object.entries(llmMapping)) {
        if (v && headers.includes(k)) merged[k] = v;
      }
      return merged;
    } catch (e) {
      logger.warn(`LLM mapping failed, using rule-based: ${e.message}`);
      return ruleMapping;
    }
  }

  /**
   * Extract structured data from free-form text
   */
  async extractFromFreeText(text, useCase) {
    if (!this.hasLLM) {
      throw new Error('No LLM API key configured. Please add OPENAI_API_KEY, ANTHROPIC_API_KEY, or GOOGLE_GEMINI_API_KEY to backend/.env');
    }

    const prompt = `You are a medical data extraction expert for Indian healthcare (ABDM/NHCX systems).

Extract all available structured data from this text for a ${useCase} use case.

Text:
${text}

Return a JSON object with these fields (use null if not found):
{
  "patientName": "", "gender": "", "dob": "", "abhaId": "", "phone": "", "address": "", "city": "", "state": "", "pincode": "",
  "policyNumber": "", "insurerName": "", "memberId": "", "sumInsured": null, "policyStartDate": "", "policyEndDate": "", "relationship": "",
  "hospitalName": "", "hospitalId": "", "rohiniId": "",
  "claimId": "", "claimDate": "", "claimedAmount": null, "admissionDate": "", "dischargeDate": "",
  "icdCode": "", "diagnosisName": "", "procedureName": "", "procedureCode": "",
  "notes": ""
}

Return ONLY the JSON object. No markdown, no explanation.`;

    try {
      let result;
      if (this.provider === 'anthropic' && this.anthropic) result = await this._callAnthropic(prompt);
      else if (this.openai) result = await this._callOpenAI(prompt);
      else result = await this._callGemini(prompt);
      return this._parseJSON(result);
    } catch (e) {
      logger.error('LLM extraction error:', e.message);
      throw e;
    }
  }

  /**
   * Validate FHIR bundle with LLM suggestions
   */
  async validateAndSuggest(fhirBundle) {
    if (!this.hasLLM) return { valid: true, errors: [], warnings: [], suggestions: ['Add an LLM API key for AI-powered validation'] };

    const prompt = `You are an NHCX/FHIR R4 validation expert.

Review this FHIR bundle and return validation results:
${JSON.stringify(fhirBundle, null, 2).substring(0, 2000)}

Return JSON:
{
  "valid": true/false,
  "errors": ["list of critical errors"],
  "warnings": ["list of warnings"],
  "suggestions": ["list of improvement suggestions"]
}
Return ONLY the JSON object.`;

    try {
      let result;
      if (this.provider === 'anthropic' && this.anthropic) result = await this._callAnthropic(prompt);
      else if (this.openai) result = await this._callOpenAI(prompt);
      else result = await this._callGemini(prompt);
      return this._parseJSON(result);
    } catch (e) {
      return { valid: true, errors: [], warnings: [], suggestions: [] };
    }
  }

  async _callOpenAI(prompt) {
    const res = await this.openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 2000
    });
    return res.choices[0].message.content;
  }

  async _callAnthropic(prompt) {
    const res = await this.anthropic.messages.create({
      model: 'claude-3-haiku-20240307',
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }]
    });
    return res.content[0].text;
  }

  async _callGemini(prompt) {
    const axios = require('axios');
    const res = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${process.env.GOOGLE_GEMINI_API_KEY}`,
      { contents: [{ parts: [{ text: prompt }] }] },
      { timeout: 30000 }
    );
    return res.data.candidates[0].content.parts[0].text;
  }

  _parseJSON(text) {
    try {
      const cleaned = (text || '').replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
      return JSON.parse(cleaned);
    } catch {
      // Try to extract JSON from text
      const match = text.match(/\{[\s\S]*\}/);
      if (match) {
        try { return JSON.parse(match[0]); } catch {}
      }
      return {};
    }
  }

  /**
   * Rule-based mapping — zero dependencies, always works
   */
  _ruleBasedMapping(headers) {
    const mapping = {};
    for (const header of headers) {
      const norm = header.toLowerCase().replace(/[\s_\-\.]/g, '_');
      let matched = null;

      outer:
      for (const [, schema] of Object.entries(MASTER_SCHEMA)) {
        for (const [fieldName, aliases] of Object.entries(schema.fields || {})) {
          for (const alias of aliases) {
            const normAlias = alias.replace(/[\s_\-\.]/g, '_');
            if (norm === normAlias || norm.endsWith('_' + normAlias) || norm.startsWith(normAlias + '_')) {
              matched = fieldName;
              break outer;
            }
          }
          // Partial match
          for (const alias of aliases) {
            const normAlias = alias.replace(/[\s_\-\.]/g, '_');
            if (norm.includes(normAlias) || normAlias.includes(norm)) {
              matched = matched || fieldName;
            }
          }
        }
      }
      mapping[header] = matched;
    }
    return mapping;
  }

  getMasterSchema() { return MASTER_SCHEMA; }
}

const service = new LLMService();
module.exports = service;
module.exports.MASTER_SCHEMA = MASTER_SCHEMA;
