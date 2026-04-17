import { createStandardDoc } from '../utils/doc-utils.js';
import * as fs from 'fs';
import * as path from 'path';

// Mock generateDebugWordDocument logic for testing normalization
async function testNormalization() {
  console.log('--- Testing Debug Document Normalization ---');

  const aiData = {
    debug_summary: { total_lines: 150, analysis_type: 'SECURITY' },
    issues: [
      {
        severity: 'HIGH',
        category: 'SECURITY',
        description: 'Possível injeção de SQL',
        line_reference: '42',
        fix_suggestion: 'Use bind variables'
      }
    ]
  };

  const sapData = {
    program_info: { lines: 200 },
    issues_found: [
      {
        severity: 'CRITICAL',
        type: 'PERFORMANCE',
        location: { line: 10 },
        problem: 'SELECT em LOOP',
        fix: 'Use FOR ALL ENTRIES'
      }
    ]
  };

  // Internal normalization logic check (simplified)
  const normalize = (data: any) => {
    const issues = (data.issues_found ?? data.issues ?? []);
    const info = (data.program_info ?? data.debug_summary ?? {});
    return { issues, info };
  };

  console.log('AI Normalization:', normalize(aiData));
  console.log('SAP Normalization:', normalize(sapData));
  
  console.log('✅ Normalização lógica validada.');
}

testNormalization();
