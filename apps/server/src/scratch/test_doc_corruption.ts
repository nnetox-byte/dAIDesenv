import { createStandardDoc } from '../utils/doc-utils.js';
import * as fs from 'fs';
import * as path from 'path';

async function test() {
  console.log('--- Testing Word Document Generation ---');
  
  const options = {
    metadata: {
      title: 'Teste de Sanitização XML',
      version: '1.0.TEST'
    },
    sections: [
      {
        title: 'Texto com Caracteres Inválidos',
        content: 'Este texto contém caracteres que quebram o XML: \x00 \x07 \x0B \x0C (Vertical Tab e Form Feed).'
      },
      {
        title: 'Código ABAP com Caracteres Especiais',
        content: '* Comentário legado \x01\x02\x03\nREPORT ZTEST.\nWRITE: / "Olá Mundo".',
        type: 'code' as const
      }
    ]
  };

  try {
    const buffer = await createStandardDoc(options);
    const outputPath = path.join(process.cwd(), 'scratch', 'test_output.docx');
    
    // Ensure scratch exists
    if (!fs.existsSync(path.dirname(outputPath))) {
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    }
    
    fs.writeFileSync(outputPath, buffer);
    console.log(`✅ Documento gerado com sucesso em: ${outputPath}`);
    console.log(`Tamanho: ${buffer.length} bytes`);
    
    // Simple ZIP validation (DOCX is a ZIP)
    if (buffer[0] === 0x50 && buffer[1] === 0x4B) {
      console.log('✅ Assinatura ZIP (PK) detectada. Buffer parece válido.');
    } else {
      console.log('❌ Assinatura ZIP não encontrada!');
    }
  } catch (err) {
    console.error('❌ Falha na geração do documento:', err);
  }
}

test();
