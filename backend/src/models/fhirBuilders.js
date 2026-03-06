const { v4: uuidv4 } = require('uuid');
const moment = require('moment');
const { buildCodeableConcept, mapICD10ToSnomed, mapProcedureToSnomed } = require('../mappers/snomedMapper');

const NHCX_PROFILES = {
  CoverageEligibilityRequest: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/CoverageEligibilityRequest',
  CoverageEligibilityResponse: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/CoverageEligibilityResponse',
  Claim: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/Claim',
  ClaimResponse: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/ClaimResponse',
  Communication: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/Communication',
  Patient: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/Patient',
  Coverage: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/Coverage',
  Organization: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/Organization',
  Practitioner: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/Practitioner',
  Condition: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/Condition',
  Procedure: 'https://nrces.in/ndhm/fhir/r4/StructureDefinition/Procedure'
};

const SYSTEMS = {
  ABHA: 'https://healthid.ndhm.gov.in',
  PMJAY: 'https://pmjay.gov.in',
  NIN: 'http://nrces.in/ndhm/fhir/r4/CodeSystem/ndhm-identifier-type-code',
  ICD10: 'http://hl7.org/fhir/sid/icd-10',
  SNOMED: 'http://snomed.info/sct',
  LOINC: 'http://loinc.org',
  RXNORM: 'http://www.nlm.nih.gov/research/umls/rxnorm',
  NHCX_CLAIM_TYPE: 'http://nrces.in/ndhm/fhir/r4/CodeSystem/nhcx-claim-type',
  NHCX_CLAIM_SUB_TYPE: 'http://nrces.in/ndhm/fhir/r4/CodeSystem/nhcx-claim-sub-type'
};

// ─── Utility Helpers ────────────────────────────────────────────────────────

function makeId() { return uuidv4(); }

function makeFullUrl(resourceType, id) {
  return `urn:uuid:${id}`;
}

function makeReference(resourceType, id, display = null) {
  const ref = { reference: `${resourceType}/${id}` };
  if (display) ref.display = display;
  return ref;
}

function formatDate(dateStr) {
  if (!dateStr) return moment().format('YYYY-MM-DD');
  const formats = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD-MM-YYYY', 'YYYYMMDD', 'DD MMM YYYY'];
  const m = moment(dateStr, formats, true);
  return m.isValid() ? m.format('YYYY-MM-DD') : moment().format('YYYY-MM-DD');
}

function formatDateTime(dateStr) {
  if (!dateStr) return moment().toISOString();
  return moment(dateStr).isValid() ? moment(dateStr).toISOString() : moment().toISOString();
}

// ─── Patient Resource Builder ────────────────────────────────────────────────

function buildPatient(data) {
  const id = data.patientId || makeId();
  const identifiers = [];

  if (data.abhaId) {
    identifiers.push({
      type: { coding: [{ system: SYSTEMS.NIN, code: 'ABHA', display: 'Ayushman Bharat Health Account' }] },
      system: SYSTEMS.ABHA,
      value: data.abhaId
    });
  }

  if (data.patientId && !data.abhaId) {
    identifiers.push({
      type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'MR', display: 'Medical Record Number' }] },
      value: data.patientId
    });
  }

  const patient = {
    resourceType: 'Patient',
    id,
    meta: { profile: [NHCX_PROFILES.Patient] },
    identifier: identifiers,
    name: [{
      use: 'official',
      text: data.patientName || data.name || 'Unknown',
      family: data.lastName || (data.patientName || '').split(' ').slice(-1)[0] || '',
      given: [data.firstName || (data.patientName || '').split(' ')[0] || '']
    }],
    gender: mapGender(data.gender),
    birthDate: data.dob ? formatDate(data.dob) : undefined,
    telecom: [],
    address: []
  };

  if (data.phone || data.mobile) {
    patient.telecom.push({ system: 'phone', value: data.phone || data.mobile, use: 'mobile' });
  }
  if (data.email) {
    patient.telecom.push({ system: 'email', value: data.email });
  }
  if (data.address) {
    patient.address.push({ use: 'home', text: data.address, city: data.city, state: data.state, postalCode: data.pincode });
  }

  return { resource: patient, id, fullUrl: makeFullUrl('Patient', id) };
}

// ─── Organization Resource Builder ───────────────────────────────────────────

function buildOrganization(data, type = 'hospital') {
  const id = data.orgId || data.hospitalId || data.insurerId || makeId();
  const org = {
    resourceType: 'Organization',
    id,
    meta: { profile: [NHCX_PROFILES.Organization] },
    identifier: [],
    name: data.orgName || data.hospitalName || data.insurerName || data.providerName || 'Unknown Organization',
    type: [{
      coding: type === 'insurer'
        ? [{ system: 'http://terminology.hl7.org/CodeSystem/organization-type', code: 'ins', display: 'Insurance Company' }]
        : [{ system: 'http://terminology.hl7.org/CodeSystem/organization-type', code: 'prov', display: 'Healthcare Provider' }]
    }]
  };

  if (data.rohiniId) {
    org.identifier.push({ system: 'https://rohini.gov.in', value: data.rohiniId });
  }
  if (data.insurerId && type === 'insurer') {
    org.identifier.push({ system: 'https://irdai.gov.in', value: data.insurerId });
  }
  if (data.gstin) {
    org.identifier.push({ system: 'https://gstin.gov.in', value: data.gstin });
  }

  return { resource: org, id, fullUrl: makeFullUrl('Organization', id) };
}

// ─── Coverage Resource Builder ────────────────────────────────────────────────

function buildCoverage(data, patientRef, insurerRef) {
  const id = data.coverageId || data.policyNumber || makeId();
  const coverage = {
    resourceType: 'Coverage',
    id,
    meta: { profile: [NHCX_PROFILES.Coverage] },
    identifier: [{ system: 'https://nhcx.gov.in/coverage', value: id }],
    status: 'active',
    type: {
      coding: [{
        system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
        code: data.policyType === 'GOVERNMENT' ? 'PUBLICPOL' : 'HIP',
        display: data.policyType === 'GOVERNMENT' ? 'public healthcare' : 'health insurance plan policy'
      }]
    },
    subscriberId: data.subscriberId || data.memberId || data.policyNumber || '',
    beneficiary: patientRef,
    relationship: {
      coding: [{
        system: 'http://terminology.hl7.org/CodeSystem/subscriber-relationship',
        code: mapRelationship(data.relationship),
        display: data.relationship || 'Self'
      }]
    },
    payor: [insurerRef],
    period: {
      start: data.policyStartDate ? formatDate(data.policyStartDate) : undefined,
      end: data.policyEndDate ? formatDate(data.policyEndDate) : undefined
    }
  };

  if (data.groupNumber) {
    coverage.class = [{ type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/coverage-class', code: 'group' }] }, value: data.groupNumber }];
  }
  if (data.sumInsured || data.coverageAmount) {
    coverage.costToBeneficiary = [{
      type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/coverage-copay-type', code: 'maxout' }] },
      valueMoney: { value: parseFloat(data.sumInsured || data.coverageAmount), currency: 'INR' }
    }];
  }

  return { resource: coverage, id, fullUrl: makeFullUrl('Coverage', id) };
}

// ─── Condition Resource Builder ───────────────────────────────────────────────

function buildCondition(diagData, patientRef) {
  const id = makeId();
  const icdCode = diagData.icdCode || diagData.diagnosisCode;
  const snomedMapping = icdCode ? mapICD10ToSnomed(icdCode) : null;

  const coding = [];
  if (icdCode) coding.push({ system: SYSTEMS.ICD10, code: icdCode, display: diagData.diagnosisName || diagData.description });
  if (snomedMapping) coding.push(snomedMapping);

  const condition = {
    resourceType: 'Condition',
    id,
    meta: { profile: [NHCX_PROFILES.Condition] },
    clinicalStatus: {
      coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }]
    },
    verificationStatus: {
      coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: 'confirmed' }]
    },
    code: { coding, text: diagData.diagnosisName || diagData.description || icdCode },
    subject: patientRef,
    onsetDateTime: diagData.onsetDate ? formatDate(diagData.onsetDate) : formatDate(new Date())
  };

  return { resource: condition, id, fullUrl: makeFullUrl('Condition', id) };
}

// ─── Procedure Resource Builder ───────────────────────────────────────────────

function buildProcedure(procData, patientRef) {
  const id = makeId();
  const snomedMapping = mapProcedureToSnomed(procData.procedureName || procData.description);
  const coding = [];
  if (procData.procedureCode) coding.push({ system: 'http://www.cms.gov/Medicare/Coding/ICD10', code: procData.procedureCode, display: procData.procedureName });
  if (snomedMapping) coding.push(snomedMapping);

  return {
    resource: {
      resourceType: 'Procedure',
      id,
      meta: { profile: [NHCX_PROFILES.Procedure] },
      status: 'completed',
      code: { coding, text: procData.procedureName || procData.description || procData.procedureCode },
      subject: patientRef,
      performedDateTime: procData.performedDate ? formatDate(procData.performedDate) : undefined
    },
    id,
    fullUrl: makeFullUrl('Procedure', id)
  };
}

// ─── CoverageEligibilityRequest Builder ──────────────────────────────────────

function buildCoverageEligibilityRequest(data, refs) {
  const id = makeId();
  const resource = {
    resourceType: 'CoverageEligibilityRequest',
    id,
    meta: { profile: [NHCX_PROFILES.CoverageEligibilityRequest] },
    identifier: [{ system: 'https://nhcx.gov.in/eligibility-request', value: data.requestId || id }],
    status: 'active',
    purpose: ['benefits', 'validation'],
    patient: refs.patient,
    created: formatDateTime(data.requestDate || new Date()),
    insurer: refs.insurer,
    provider: refs.provider,
    insurance: [{
      focal: true,
      coverage: refs.coverage
    }]
  };

  if (data.serviceType) {
    resource.item = [{
      category: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/ex-benefitcategory', code: '1', display: data.serviceType }] }
    }];
  }

  return { resource, id, fullUrl: makeFullUrl('CoverageEligibilityRequest', id) };
}

// ─── Claim Resource Builder ───────────────────────────────────────────────────

function buildClaim(data, refs) {
  const id = data.claimId || makeId();
  const isPreAuth = data.claimType === 'preauth' || data.useCase === 'preauth';

  const claim = {
    resourceType: 'Claim',
    id,
    meta: { profile: [NHCX_PROFILES.Claim] },
    identifier: [{ system: 'https://nhcx.gov.in/claim', value: data.claimId || id }],
    status: 'active',
    type: {
      coding: [{
        system: SYSTEMS.NHCX_CLAIM_TYPE,
        code: isPreAuth ? 'preauthorization' : 'institutional',
        display: isPreAuth ? 'Pre-Authorization' : 'Institutional'
      }]
    },
    subType: data.claimSubType ? {
      coding: [{ system: SYSTEMS.NHCX_CLAIM_SUB_TYPE, code: data.claimSubType }]
    } : undefined,
    use: isPreAuth ? 'preauthorization' : 'claim',
    patient: refs.patient,
    billablePeriod: {
      start: formatDate(data.admissionDate || data.serviceStartDate),
      end: formatDate(data.dischargeDate || data.serviceEndDate)
    },
    created: formatDateTime(data.claimDate || new Date()),
    insurer: refs.insurer,
    provider: refs.provider,
    priority: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/processpriority', code: data.priority || 'normal' }] },
    insurance: [{ sequence: 1, focal: true, coverage: refs.coverage }],
    total: { value: parseFloat(data.claimedAmount || data.totalAmount || 0), currency: 'INR' }
  };

  // Diagnosis items
  if (refs.conditions && refs.conditions.length > 0) {
    claim.diagnosis = refs.conditions.map((condRef, index) => ({
      sequence: index + 1,
      diagnosisReference: condRef,
      type: [{
        coding: [{
          system: 'http://terminology.hl7.org/CodeSystem/ex-diagnosistype',
          code: index === 0 ? 'principal' : 'admitting'
        }]
      }]
    }));
  }

  // Procedure items
  if (refs.procedures && refs.procedures.length > 0) {
    claim.procedure = refs.procedures.map((procRef, index) => ({
      sequence: index + 1,
      procedureReference: procRef
    }));
  }

  // Claim items / billing items
  const items = data.items || data.billingItems || [];
  if (items.length > 0) {
    claim.item = items.map((item, index) => {
      const snomedCode = mapProcedureToSnomed(item.description || item.serviceName);
      const coding = [];
      if (item.serviceCode) coding.push({ system: 'http://www.cms.gov/Medicare/Coding/ICD10', code: item.serviceCode, display: item.description });
      if (snomedCode) coding.push(snomedCode);

      return {
        sequence: index + 1,
        productOrService: { coding, text: item.description || item.serviceName },
        quantity: { value: parseFloat(item.quantity || 1) },
        unitPrice: { value: parseFloat(item.unitPrice || item.rate || 0), currency: 'INR' },
        net: { value: parseFloat(item.netAmount || item.amount || 0), currency: 'INR' }
      };
    });
  }

  if (data.hospitalizationType) {
    claim.supportingInfo = [{
      sequence: 1,
      category: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/claiminformationcategory', code: 'info' }] },
      code: { coding: [{ system: 'https://nhcx.gov.in/hospitalization-type', code: data.hospitalizationType }] }
    }];
  }

  return { resource: claim, id, fullUrl: makeFullUrl('Claim', id) };
}

// ─── Communication Resource Builder ──────────────────────────────────────────

function buildCommunication(data, refs) {
  const id = data.communicationId || makeId();
  const communication = {
    resourceType: 'Communication',
    id,
    meta: { profile: [NHCX_PROFILES.Communication] },
    identifier: [{ system: 'https://nhcx.gov.in/communication', value: data.communicationId || id }],
    status: data.status || 'completed',
    category: [{
      coding: [{
        system: 'https://nhcx.gov.in/communication-category',
        code: data.category || 'medical-records',
        display: data.categoryDisplay || 'Medical Records'
      }]
    }],
    subject: refs.patient,
    about: refs.claim ? [refs.claim] : undefined,
    sent: formatDateTime(data.sentDate || new Date()),
    recipient: refs.insurer ? [refs.insurer] : [],
    sender: refs.provider,
    payload: []
  };

  if (data.message || data.notes) {
    communication.payload.push({ contentString: data.message || data.notes });
  }
  if (data.attachments) {
    const attachments = Array.isArray(data.attachments) ? data.attachments : [data.attachments];
    attachments.forEach(att => {
      communication.payload.push({
        contentAttachment: {
          contentType: att.contentType || 'application/pdf',
          url: att.url || undefined,
          title: att.title || att.name || 'Document'
        }
      });
    });
  }

  return { resource: communication, id, fullUrl: makeFullUrl('Communication', id) };
}

// ─── FHIR Bundle Builder ──────────────────────────────────────────────────────

function buildBundle(useCase, resources) {
  const bundleId = makeId();
  const entries = resources.map(({ resource, fullUrl }) => ({
    fullUrl,
    resource,
    request: {
      method: 'POST',
      url: resource.resourceType
    }
  }));

  return {
    resourceType: 'Bundle',
    id: bundleId,
    meta: {
      versionId: '1',
      lastUpdated: moment().toISOString(),
      profile: ['https://nrces.in/ndhm/fhir/r4/StructureDefinition/Bundle']
    },
    identifier: {
      system: 'https://nhcx.gov.in',
      value: bundleId
    },
    type: 'collection',
    timestamp: moment().toISOString(),
    entry: entries
  };
}

// ─── Helper Mappers ───────────────────────────────────────────────────────────

function mapGender(gender) {
  if (!gender) return 'unknown';
  const g = gender.toLowerCase();
  if (g === 'm' || g === 'male') return 'male';
  if (g === 'f' || g === 'female') return 'female';
  if (g === 'o' || g === 'other') return 'other';
  return 'unknown';
}

function mapRelationship(rel) {
  if (!rel) return 'self';
  const r = rel.toLowerCase();
  if (r === 'self' || r === 'subscriber') return 'self';
  if (r === 'spouse' || r === 'wife' || r === 'husband') return 'spouse';
  if (r === 'child' || r === 'son' || r === 'daughter') return 'child';
  if (r === 'parent' || r === 'father' || r === 'mother') return 'parent';
  return 'other';
}

module.exports = {
  buildPatient,
  buildOrganization,
  buildCoverage,
  buildCondition,
  buildProcedure,
  buildCoverageEligibilityRequest,
  buildClaim,
  buildCommunication,
  buildBundle,
  makeReference,
  makeFullUrl,
  formatDate,
  formatDateTime,
  NHCX_PROFILES,
  SYSTEMS
};
