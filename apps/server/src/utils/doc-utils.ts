import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from 'docx';
import { logger } from '../lib/logger.js';

/**
 * Removes invalid XML characters that would corrupt the DOCX file.
 * Word documents are ZIPs of XML files, and XML does not allow certain control characters.
 */
export function sanitizeForDocx(text: string | any): string {
  if (text === null || text === undefined) return '';
  
  let str = '';
  if (typeof text === 'object') {
    try {
      str = JSON.stringify(text);
    } catch {
      str = String(text);
    }
  } else {
    str = String(text);
  }

  // Remove invalid XML characters:
  // Ranges: 0x00-0x08, 0x0B-0x0C, 0x0E-0x1F
  // Also common in ABAP legacy: characters like \v (0x0B) or \f (0x0C)
  return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '');
}

/**
 * Robust helper to extract text from generic AI response objects
 */
export function extractSafeText(obj: any): string {
  if (typeof obj === 'string') return sanitizeForDocx(obj);
  if (typeof obj === 'number') return String(obj);
  if (Array.isArray(obj)) return obj.map(extractSafeText).join(', ');
  if (obj && typeof obj === 'object') {
    return sanitizeForDocx(
      obj.text || obj.description || obj.content || obj.title || 
      Object.values(obj).filter(v => typeof v === 'string').join(' ') || ''
    );
  }
  return '';
}

export interface DocBuilderOptions {
  sections: {
    title: string;
    content: any; // string, array of strings, or array of objects with {title, description, code}
    type?: 'text' | 'list' | 'code' | 'mixed';
  }[];
  metadata?: {
    title?: string;
    version?: string;
    author?: string;
    date?: string;
  };
}

/**
 * Generates a standard, premium looking Word document buffer.
 */
export async function createStandardDoc(options: DocBuilderOptions): Promise<Buffer> {
  const children: any[] = [];

  // 1. Header/Title
  if (options.metadata?.title) {
    children.push(new Paragraph({
      text: sanitizeForDocx(options.metadata.title),
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
    }));
  }

  if (options.metadata?.version || options.metadata?.date) {
    children.push(new Paragraph({
      children: [
        new TextRun({ 
          text: `Versão: ${options.metadata.version || '1.0'} | Data: ${options.metadata.date || new Date().toLocaleDateString('pt-BR')}`,
          bold: true,
          size: 20,
          color: "666666"
        })
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 600 },
    }));
  }

  // 2. Sections
  options.sections.forEach((section, idx) => {
    // Section Heading
    children.push(new Paragraph({
      text: `${idx + 1}. ${sanitizeForDocx(section.title)}`,
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 400, after: 200 },
    }));

    const content = section.content;

    if (!content) return;

    if (typeof content === 'string') {
      addMultiLineParagraph(children, content);
    } else if (Array.isArray(content)) {
      content.forEach(item => {
        if (typeof item === 'string') {
          children.push(new Paragraph({
            children: [new TextRun({ text: `• ${sanitizeForDocx(item)}`, size: 22 })],
            indent: { left: 720 },
            spacing: { after: 120 }
          }));
        } else if (typeof item === 'object' && item !== null) {
          // Mixed object handling (common in debug/migration)
          if (item.title || item.step) {
            children.push(new Paragraph({
              children: [new TextRun({ text: sanitizeForDocx(item.title || `Passo ${item.step}`), bold: true, size: 22 })],
              spacing: { before: 120, after: 60 }
            }));
          }
          if (item.description || item.criteria || item.risk) {
            addMultiLineParagraph(children, item.description || item.criteria || item.risk);
          }
          if (item.code_proposal || item.fix_suggestion || item.code) {
            addCodeBlock(children, item.code_proposal || item.fix_suggestion || item.code);
          }
          // If it's a simple key-value object not covered above
          if (!item.title && !item.description && !item.code_proposal && !item.code) {
             addMultiLineParagraph(children, extractSafeText(item));
          }
        }
      });
    } else if (typeof content === 'object') {
      addMultiLineParagraph(children, extractSafeText(content));
    }
  });

  // 3. Footer
  children.push(new Paragraph({
    children: [
      new TextRun({ 
        text: "__________________________________________________", 
        color: "EEEEEE" 
      })
    ],
    spacing: { before: 800 },
    alignment: AlignmentType.CENTER
  }));
  
  children.push(new Paragraph({
    children: [
      new TextRun({ 
        text: "Gerado automaticamente por dAIDesenv — SAP AI Integration Platform",
        size: 16,
        color: "999999",
        italic: true
      })
    ],
    alignment: AlignmentType.CENTER,
    spacing: { top: 120 }
  }));

  const doc = new Document({
    sections: [{
      properties: {},
      children: children,
    }],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

function addMultiLineParagraph(children: any[], text: string) {
  const lines = sanitizeForDocx(text).split('\n');
  lines.forEach(line => {
    if (line.trim()) {
      children.push(new Paragraph({
        children: [new TextRun({ text: line, size: 22 })],
        spacing: { after: 120 },
        alignment: AlignmentType.JUSTIFIED
      }));
    }
  });
}

function addCodeBlock(children: any[], code: string) {
  const lines = sanitizeForDocx(code).split('\n');
  children.push(new Paragraph({
    children: lines.map((line, i) => new TextRun({
      text: line,
      break: i > 0 ? 1 : 0,
      font: "Courier New",
      size: 18,
      color: "2C3E50"
    })),
    spacing: { before: 200, after: 200 },
    indent: { left: 400 },
    shading: { fill: "F8F9FA" }
  }));
}
