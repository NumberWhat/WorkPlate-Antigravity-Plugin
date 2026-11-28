import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import type { DocFormat } from '../shared/types.js';

const CODE_EXT_MAP: Record<string, string> = {
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.js': 'javascript',
  '.jsx': 'jsx',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.py': 'python',
  '.json': 'json',
  '.jsonc': 'json',
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.scss': 'css',
  '.cs': 'csharp',
  '.go': 'go',
  '.rs': 'rust',
  '.java': 'java',
  '.cpp': 'cpp',
  '.c': 'c',
  '.h': 'c',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.xml': 'xml',
  '.sql': 'sql',
  '.sh': 'bash',
  '.ps1': 'powershell',
};

const IMAGE_MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
};

export function detectFormat(filePath: string): { format: DocFormat; language?: string } {
  const ext = path.extname(filePath).toLowerCase();
  if (IMAGE_MIME_MAP[ext]) {
    return { format: 'image', language: ext.slice(1) };
  }
  if (ext === '.md' || ext === '.mdx' || ext === '.markdown' || ext === '.txt') {
    return { format: 'markdown', language: 'markdown' };
  }
  if (ext === '.docx') {
    return { format: 'docx' };
  }
  if (ext === '.doc') {
    return { format: 'doc_readonly' };
  }
  if (CODE_EXT_MAP[ext]) {
    return { format: 'code', language: CODE_EXT_MAP[ext] };
  }
  return { format: 'code', language: 'plaintext' };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function encodeXmlEntities(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function extractTextFromDocxXml(xml: string): string {
  const paragraphs: string[] = [];
  const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let pMatch: RegExpExecArray | null;
  while ((pMatch = pRegex.exec(xml)) !== null) {
    const pBody = pMatch[1];
    const parts: string[] = [];
    const tokenRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tokenRegex.exec(pBody)) !== null) {
      if (tMatch[1] !== undefined) {
        parts.push(decodeXmlEntities(tMatch[1]));
      } else if (tMatch[0].startsWith('<w:tab')) {
        parts.push('\t');
      } else {
        parts.push('\n');
      }
    }
    paragraphs.push(parts.join(''));
  }
  return paragraphs.join('\n');
}

function buildMinimalDocxXml(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const pNodes = lines
    .map((line) => {
      const escaped = encodeXmlEntities(line);
      return `<w:p><w:r><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`;
    })
    .join('');
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>${pNodes}<w:sectPr/></w:body></w:document>`
  );
}

function mergeTextIntoDocxXml(originalXml: string, newText: string): string {
  const newLines = newText.replace(/\r\n/g, '\n').split('\n');
  const bodyMatch = originalXml.match(/<w:body>([\s\S]*?)<\/w:body>/);
  if (!bodyMatch) {
    return buildMinimalDocxXml(newText);
  }
  const bodyContent = bodyMatch[1];
  const sectPrMatch = bodyContent.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>|<w:sectPr\b[^>]*\/>/);
  const sectPr = sectPrMatch ? sectPrMatch[0] : '';

  // Extract existing paragraph style headers (<w:pPr>...</w:pPr>) so we preserve heading/list formatting where possible
  const existingPPr: string[] = [];
  const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let m: RegExpExecArray | null;
  while ((m = pRegex.exec(bodyContent)) !== null) {
    const pPrMatch = m[1].match(/<w:pPr\b[\s\S]*?<\/w:pPr>/);
    existingPPr.push(pPrMatch ? pPrMatch[0] : '');
  }

  const rebuiltParagraphs = newLines
    .map((line, idx) => {
      const pPr = idx < existingPPr.length ? existingPPr[idx] : '';
      const escaped = encodeXmlEntities(line);
      return `<w:p>${pPr}<w:r><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`;
    })
    .join('');

  return originalXml.replace(
    /<w:body>[\s\S]*?<\/w:body>/,
    `<w:body>${rebuiltParagraphs}${sectPr}</w:body>`
  );
}

async function createMinimalDocxBuffer(text: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `</Relationships>`
  );
  zip.file('word/document.xml', buildMinimalDocxXml(text));
  return zip.generateAsync({ type: 'nodebuffer' });
}

function extractReadableTextFromLegacyDoc(buffer: Buffer): string {
  // Best-effort UTF-16LE / ASCII text extraction for legacy binary .doc preview
  const utf16 = buffer.toString('utf16le');
  const matches = utf16.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef\x20-\x7e\r\n\t]{8,}/g);
  if (matches && matches.length > 0) {
    const cleaned = matches
      .map((s) => s.replace(/\r/g, '\n').trim())
      .filter((s) => s.length >= 8 && !/^[\x20-\x2f]+$/.test(s))
      .slice(0, 400)
      .join('\n\n');
    if (cleaned.length > 20) return cleaned;
  }
  return '(旧版二进制 .doc 文件暂不支持直接无损回写，请点击顶部「转为 .docx」或「转为 .md」开启完整实时协同编辑。)';
}

export async function readDocumentContent(
  filePath: string
): Promise<{
  content: string;
  imageDataUrl?: string;
  format: DocFormat;
  language?: string;
  notice?: string;
}> {
  const { format, language } = detectFormat(filePath);

  if (!fs.existsSync(filePath)) {
    return { content: '', format, language };
  }

  if (format === 'image') {
    const ext = path.extname(filePath).toLowerCase();
    const mime = IMAGE_MIME_MAP[ext] ?? 'image/png';
    const buf = fs.readFileSync(filePath);
    const base64 = buf.toString('base64');
    const imageDataUrl = `data:${mime};base64,${base64}`;
    const textContent = ext === '.svg' ? buf.toString('utf-8') : '';
    return {
      content: textContent,
      imageDataUrl,
      format,
      language,
    };
  }

  if (format === 'docx') {
    const buf = fs.readFileSync(filePath);
    const zip = await JSZip.loadAsync(buf);
    const docXmlFile = zip.file('word/document.xml');
    if (!docXmlFile) {
      return {
        content: '',
        format,
        notice: '无法解析该 .docx 文件的 word/document.xml 内容。',
      };
    }
    const xml = await docXmlFile.async('string');
    return {
      content: extractTextFromDocxXml(xml),
      format,
    };
  }

  if (format === 'doc_readonly') {
    const buf = fs.readFileSync(filePath);
    return {
      content: extractReadableTextFromLegacyDoc(buf),
      format,
      notice:
        '当前为旧版二进制 .doc 只读预览模式。点击右上角「另存为 .docx」或「另存为 .md」即可启用实时编辑与 AI 写入。',
    };
  }

  const content = fs.readFileSync(filePath, 'utf-8').replace(/\r\n/g, '\n');
  return { content, format, language };
}

export async function writeDocumentContent(
  filePath: string,
  content: string,
  backupDir?: string
): Promise<void> {
  const { format } = detectFormat(filePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });

  if (format === 'doc_readonly') {
    throw new Error('Legacy .doc files are read-only. Convert to .docx or .md first.');
  }

  if (format === 'docx') {
    if (fs.existsSync(filePath)) {
      if (backupDir) {
        fs.mkdirSync(backupDir, { recursive: true });
        const backupPath = path.join(backupDir, `${path.basename(filePath)}.orig.bak`);
        if (!fs.existsSync(backupPath)) {
          fs.copyFileSync(filePath, backupPath);
        }
      }
      const buf = fs.readFileSync(filePath);
      const zip = await JSZip.loadAsync(buf);
      const docXmlFile = zip.file('word/document.xml');
      const origXml = docXmlFile ? await docXmlFile.async('string') : buildMinimalDocxXml('');
      const mergedXml = mergeTextIntoDocxXml(origXml, content);
      zip.file('word/document.xml', mergedXml);
      const outBuf = await zip.generateAsync({ type: 'nodebuffer' });
      fs.writeFileSync(filePath, outBuf);
    } else {
      const outBuf = await createMinimalDocxBuffer(content);
      fs.writeFileSync(filePath, outBuf);
    }
    return;
  }

  fs.writeFileSync(filePath, content, 'utf-8');
}
