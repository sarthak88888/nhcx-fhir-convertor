/**
 * SNOMED CT Code Mapper
 * Maps common clinical terms, ICD codes, and local codes to SNOMED CT
 */

const SNOMED_MAPPINGS = {
  // Diagnoses - ICD-10 to SNOMED CT
  icd10: {
    'I10': { code: '38341003', display: 'Hypertensive disorder', system: 'http://snomed.info/sct' },
    'E11': { code: '44054006', display: 'Diabetes mellitus type 2', system: 'http://snomed.info/sct' },
    'E10': { code: '46635009', display: 'Diabetes mellitus type 1', system: 'http://snomed.info/sct' },
    'J18': { code: '233604007', display: 'Pneumonia', system: 'http://snomed.info/sct' },
    'J06': { code: '54150009', display: 'Upper respiratory infection', system: 'http://snomed.info/sct' },
    'K21': { code: '235595009', display: 'Gastroesophageal reflux disease', system: 'http://snomed.info/sct' },
    'M79': { code: '57676002', display: 'Joint pain', system: 'http://snomed.info/sct' },
    'N18': { code: '709044004', display: 'Chronic kidney disease', system: 'http://snomed.info/sct' },
    'I25': { code: '53741008', display: 'Coronary arteriosclerosis', system: 'http://snomed.info/sct' },
    'C34': { code: '254637007', display: 'Non-small cell carcinoma of lung', system: 'http://snomed.info/sct' },
    'Z00': { code: '185349003', display: 'Encounter for examination', system: 'http://snomed.info/sct' },
    'Z12': { code: '171149006', display: 'Screening for malignant neoplasm', system: 'http://snomed.info/sct' }
  },

  // Procedures - CPT/local to SNOMED CT
  procedures: {
    'ECG': { code: '29303009', display: 'Electrocardiogram', system: 'http://snomed.info/sct' },
    'ECHO': { code: '40701008', display: 'Echocardiography', system: 'http://snomed.info/sct' },
    'XRAY': { code: '363680008', display: 'Radiographic imaging', system: 'http://snomed.info/sct' },
    'CT': { code: '77477000', display: 'Computerized axial tomography', system: 'http://snomed.info/sct' },
    'MRI': { code: '113091000', display: 'Magnetic resonance imaging', system: 'http://snomed.info/sct' },
    'USG': { code: '16310003', display: 'Diagnostic ultrasonography', system: 'http://snomed.info/sct' },
    'BLOOD_TEST': { code: '396550006', display: 'Blood test', system: 'http://snomed.info/sct' },
    'URINE_TEST': { code: '27171005', display: 'Urinalysis', system: 'http://snomed.info/sct' },
    'BIOPSY': { code: '86273004', display: 'Biopsy', system: 'http://snomed.info/sct' },
    'SURGERY': { code: '387713003', display: 'Surgical procedure', system: 'http://snomed.info/sct' },
    'DIALYSIS': { code: '108241001', display: 'Dialysis procedure', system: 'http://snomed.info/sct' },
    'CHEMOTHERAPY': { code: '367336001', display: 'Chemotherapy', system: 'http://snomed.info/sct' }
  },

  // Medications - generic name to SNOMED
  medications: {
    'METFORMIN': { code: '372567009', display: 'Metformin', system: 'http://snomed.info/sct' },
    'AMLODIPINE': { code: '386864001', display: 'Amlodipine', system: 'http://snomed.info/sct' },
    'ATORVASTATIN': { code: '373444002', display: 'Atorvastatin', system: 'http://snomed.info/sct' },
    'ASPIRIN': { code: '387458008', display: 'Aspirin', system: 'http://snomed.info/sct' },
    'PARACETAMOL': { code: '387517004', display: 'Paracetamol', system: 'http://snomed.info/sct' },
    'INSULIN': { code: '67866001', display: 'Insulin', system: 'http://snomed.info/sct' }
  },

  // Body sites
  bodySites: {
    'CHEST': { code: '51185008', display: 'Thoracic structure', system: 'http://snomed.info/sct' },
    'ABDOMEN': { code: '113345001', display: 'Abdominal structure', system: 'http://snomed.info/sct' },
    'HEAD': { code: '69536005', display: 'Head structure', system: 'http://snomed.info/sct' },
    'KNEE': { code: '57774000', display: 'Knee region structure', system: 'http://snomed.info/sct' },
    'HEART': { code: '80891009', display: 'Heart structure', system: 'http://snomed.info/sct' },
    'LUNG': { code: '39607008', display: 'Lung structure', system: 'http://snomed.info/sct' },
    'LIVER': { code: '10200004', display: 'Liver structure', system: 'http://snomed.info/sct' },
    'KIDNEY': { code: '64033007', display: 'Kidney structure', system: 'http://snomed.info/sct' }
  }
};

/**
 * Map ICD-10 code to SNOMED CT
 */
function mapICD10ToSnomed(icdCode) {
  if (!icdCode) return null;
  const normalized = icdCode.toUpperCase().replace('.', '').substring(0, 3);
  return SNOMED_MAPPINGS.icd10[normalized] || null;
}

/**
 * Map procedure keyword to SNOMED CT
 */
function mapProcedureToSnomed(procedureName) {
  if (!procedureName) return null;
  const upper = procedureName.toUpperCase();
  for (const [key, value] of Object.entries(SNOMED_MAPPINGS.procedures)) {
    if (upper.includes(key)) return value;
  }
  return null;
}

/**
 * Map medication to SNOMED CT
 */
function mapMedicationToSnomed(medicationName) {
  if (!medicationName) return null;
  const upper = medicationName.toUpperCase();
  for (const [key, value] of Object.entries(SNOMED_MAPPINGS.medications)) {
    if (upper.includes(key)) return value;
  }
  return null;
}

/**
 * Map body site to SNOMED CT
 */
function mapBodySiteToSnomed(siteName) {
  if (!siteName) return null;
  const upper = siteName.toUpperCase();
  for (const [key, value] of Object.entries(SNOMED_MAPPINGS.bodySites)) {
    if (upper.includes(key)) return value;
  }
  return null;
}

/**
 * Build a CodeableConcept with SNOMED + original code
 */
function buildCodeableConcept(originalCode, originalSystem, displayText, snomedLookupType = null) {
  const coding = [];

  // Add original coding
  if (originalCode) {
    coding.push({
      system: originalSystem || 'http://terminology.hl7.org/CodeSystem/v3-NullFlavor',
      code: originalCode,
      display: displayText
    });
  }

  // Try to add SNOMED mapping
  let snomedCoding = null;
  if (snomedLookupType === 'icd10') snomedCoding = mapICD10ToSnomed(originalCode);
  else if (snomedLookupType === 'procedure') snomedCoding = mapProcedureToSnomed(displayText);
  else if (snomedLookupType === 'medication') snomedCoding = mapMedicationToSnomed(displayText);

  if (snomedCoding) coding.push(snomedCoding);

  return { coding, text: displayText || originalCode };
}

module.exports = {
  mapICD10ToSnomed,
  mapProcedureToSnomed,
  mapMedicationToSnomed,
  mapBodySiteToSnomed,
  buildCodeableConcept,
  SNOMED_MAPPINGS
};
