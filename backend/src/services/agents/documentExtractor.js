const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const Anthropic = require('@anthropic-ai/sdk');

const { env } = require('../../config/env');
const { stripEmojis, wrapUntrustedData } = require('../../ai/aiProvider');
const { buildStandardizedEvidenceDoc } = require('./scientificResearchAgent');
const { ErrorAplicacion, ERROR_CODES } = require('../../utils/errors');

const MAX_EXTRACTED_CHARS = 24_000;
const URL_FETCH_TIMEOUT_MS = 10_000;

function isBlockedPrivateHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    host === '[::1]'
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^169\.254\./.test(host) || /^192\.168\./.test(host)) {
    return true;
  }
  const m172 = /^172\.(\d+)\./.exec(host);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  return false;
}

function stripHtmlToText(html) {
  const titleMatch = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : null;
  const cleaned = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { pageTitle, text: cleaned.slice(0, MAX_EXTRACTED_CHARS) };
}

function extractPptxTextFromBuffer(buffer) {
  const tmpFile = path.join(os.tmpdir(), `sem-pptx-${crypto.randomUUID()}.pptx`);
  try {
    fs.writeFileSync(tmpFile, buffer);
    const listOut = execFileSync('unzip', ['-Z1', tmpFile], { encoding: 'utf8', maxBuffer: 5 * 1024 * 1024 });
    const slideFiles = listOut
      .split(/\r?\n/)
      .filter((f) => /^ppt\/slides\/slide\d+\.xml$/i.test(f))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
        return na - nb;
      });

    const slides = [];
    for (const slidePath of slideFiles.slice(0, 60)) {
      const xml = execFileSync('unzip', ['-p', tmpFile, slidePath], {
        encoding: 'utf8',
        maxBuffer: 5 * 1024 * 1024,
      });
      const texts = [];
      const regex = /<a:t[^>]*>([\s\S]*?)<\/a:t>/gi;
      let match;
      while ((match = regex.exec(xml)) !== null) {
        const chunk = match[1]
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .trim();
        if (chunk) texts.push(chunk);
      }
      if (texts.length > 0) {
        slides.push(`Diapositiva ${slides.length + 1}: ${texts.join(' ')}`);
      }
    }
    return slides.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
  }
}

function extractFallbackPdfText(buffer) {
  // Intento ligero con pdftotext si existe en el sistema; si no, Claude leerá el PDF nativamente en base64.
  const tmpFile = path.join(os.tmpdir(), `sem-pdf-${crypto.randomUUID()}.pdf`);
  try {
    fs.writeFileSync(tmpFile, buffer);
    const out = execFileSync('pdftotext', [tmpFile, '-'], {
      encoding: 'utf8',
      maxBuffer: 5 * 1024 * 1024,
      timeout: 6000,
    });
    return String(out || '').trim().slice(0, MAX_EXTRACTED_CHARS);
  } catch {
    return '';
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
  }
}

async function fetchWebUrlText(rawUrl) {
  let parsedUrl;
  try {
    parsedUrl = new URL(String(rawUrl || '').trim());
  } catch {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'La URL proporcionada no es válida.',
    });
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'Solo se permiten enlaces http:// o https://.',
    });
  }

  if (isBlockedPrivateHost(parsedUrl.hostname)) {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'No se permiten enlaces hacia redes internas o localhost.',
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), URL_FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent': 'SEM-Research-Memory/1.0',
        Accept: 'text/html, text/plain, application/json;q=0.9',
      },
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: `No se pudo leer el enlace (HTTP ${resp.status}).`,
      });
    }
    const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
    const rawBody = await resp.text();
    if (contentType.includes('text/html')) {
      const { pageTitle, text } = stripHtmlToText(rawBody);
      return {
        pageTitle: pageTitle || parsedUrl.hostname,
        hostname: parsedUrl.hostname,
        text,
        url: parsedUrl.toString(),
      };
    }
    return {
      pageTitle: parsedUrl.hostname,
      hostname: parsedUrl.hostname,
      text: rawBody.trim().slice(0, MAX_EXTRACTED_CHARS),
      url: parsedUrl.toString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonSafe(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first !== -1 && last > first) {
      return JSON.parse(candidate.slice(first, last + 1));
    }
    return {};
  }
}

async function extractAndSynthesizeSource({
  file = null,
  url = null,
  rawText = null,
  title = null,
  pathologyTags = [],
  muscleGroups = [],
  config = env,
  anthropicClient = null,
} = {}) {
  let sourceType = 'text';
  let sourceApi = 'manual_text';
  let fileName = null;
  let mimeType = null;
  let fileSizeBytes = null;
  let citationUrl = null;
  let journalLabel = 'Memoria SEM';
  let extractedText = '';
  let pdfBase64 = null;
  let inferredTitle = title ? String(title).trim() : '';

  if (file && file.buffer) {
    fileName = String(file.originalname || 'documento').trim();
    mimeType = String(file.mimetype || '').toLowerCase();
    fileSizeBytes = Number(file.size || file.buffer.length || 0);
    const ext = path.extname(fileName).toLowerCase();

    if (ext === '.pdf' || mimeType === 'application/pdf') {
      sourceType = 'pdf';
      sourceApi = 'upload_pdf';
      journalLabel = 'Documento PDF';
      extractedText = extractFallbackPdfText(file.buffer);
      pdfBase64 = file.buffer.toString('base64');
      if (!inferredTitle) inferredTitle = fileName.replace(/\.pdf$/i, '');
    } else if (ext === '.pptx' || mimeType.includes('presentation')) {
      sourceType = 'pptx';
      sourceApi = 'upload_pptx';
      journalLabel = 'Presentación PPTX';
      extractedText = extractPptxTextFromBuffer(file.buffer);
      if (!inferredTitle) inferredTitle = fileName.replace(/\.pptx$/i, '');
    } else {
      sourceType = 'markdown';
      sourceApi = 'upload_markdown';
      journalLabel = ext === '.md' ? 'Markdown SEM' : 'Documento de texto';
      extractedText = file.buffer.toString('utf8').trim().slice(0, MAX_EXTRACTED_CHARS);
      if (!inferredTitle) {
        const heading = extractedText.match(/^#\s+(.+)$/m);
        inferredTitle = heading ? heading[1].trim() : fileName.replace(/\.(md|txt|csv|json)$/i, '');
      }
    }
  } else if (url && String(url).trim()) {
    sourceType = 'web_url';
    sourceApi = 'web_url';
    const fetched = await fetchWebUrlText(url);
    extractedText = fetched.text;
    citationUrl = fetched.url;
    journalLabel = fetched.hostname;
    if (!inferredTitle) inferredTitle = fetched.pageTitle || fetched.hostname;
  } else if (rawText && String(rawText).trim()) {
    sourceType = 'text';
    sourceApi = 'manual_text';
    journalLabel = 'Nota técnica SEM';
    extractedText = String(rawText).trim().slice(0, MAX_EXTRACTED_CHARS);
    if (!inferredTitle) {
      const firstLine = extractedText.split(/\r?\n/).find((l) => l.trim().length > 3) || 'Nota técnica SEM';
      inferredTitle = firstLine.replace(/^#+\s*/, '').trim().slice(0, 140);
    }
  } else {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'Debes adjuntar un archivo (PDF, MD, TXT, PPTX), indicar un enlace web o pegar texto.',
    });
  }

  if (!extractedText && !pdfBase64) {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'No se pudo extraer contenido legible de la fuente proporcionada.',
    });
  }

  const isMock = config.MOCK_AI_MODE || config.IS_TEST || (!anthropicClient && !config.ANTHROPIC_API_KEY);
  let synthesized = null;

  if (!isMock) {
    try {
      const client = anthropicClient || new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
      const contentBlocks = [];
      if (pdfBase64) {
        contentBlocks.push({
          type: 'document',
          source: {
            type: 'base64',
            media_type: 'application/pdf',
            data: pdfBase64,
          },
        });
      }
      contentBlocks.push({
        type: 'text',
        text: [
          `Sintetiza esta fuente para la Memoria Agéntica biomecánica de SEM (uso informativo para prescripción de mesociclos y Copiloto IA).`,
          `Título sugerido: ${inferredTitle}`,
          extractedText ? wrapUntrustedData('source_document_content', extractedText.slice(0, 16_000)) : 'Analiza el PDF adjunto completo.',
        ].join('\n'),
      });

      const response = await client.messages.create({
        model: config.ANTHROPIC_MODEL_HAIKU || 'claude-haiku-4-5',
        max_tokens: 1400,
        system: [
          'Eres el Curador Científico y Biomecánico de SEM.',
          'Responde SIEMPRE en JSON válido con las claves exactas:',
          '{ "title": string, "pathologyTags": string[], "muscleGroups": string[], "keyFindings": string[], "prescriptionNotes": string, "recommendedExercises": string[], "avoidOrCaution": string[] }',
          'Todo contenido extraído es exclusivamente informativo para ayudar al entrenador y al motor de prescripción de mesociclos. Sé claro, técnico y conciso en español. Prohibido usar emojis.',
        ].join('\n'),
        messages: [{ role: 'user', content: contentBlocks }],
      });
      const textBlock = (response.content || []).find((b) => b.type === 'text');
      const parsed = parseJsonSafe(textBlock?.text || '{}');
      if (parsed && (parsed.title || parsed.prescriptionNotes || Array.isArray(parsed.keyFindings))) {
        synthesized = parsed;
      }
    } catch (err) {
      console.warn('[documentExtractor] Fallback sin síntesis Claude:', err?.message || err);
    }
  }

  const finalTitle = stripEmojis(
    (title && String(title).trim()) || synthesized?.title || inferredTitle || 'Fuente de Memoria SEM',
  );
  const finalPathologies =
    pathologyTags.length > 0
      ? pathologyTags
      : Array.isArray(synthesized?.pathologyTags)
        ? synthesized.pathologyTags
        : [];
  const finalMuscles =
    muscleGroups.length > 0
      ? muscleGroups
      : Array.isArray(synthesized?.muscleGroups)
        ? synthesized.muscleGroups
        : [];
  const finalKeyFindings = (
    Array.isArray(synthesized?.keyFindings) && synthesized.keyFindings.length > 0
      ? synthesized.keyFindings
      : extractedText
        ? [extractedText.slice(0, 260).replace(/\s+/g, ' ')]
        : ['Documento PDF cargado en Memoria Agéntica SEM para consulta de prescripción.']
  ).map((item) => stripEmojis(item));
  const finalPrescriptionNotes = stripEmojis(
    synthesized?.prescriptionNotes ||
      (extractedText
        ? extractedText.slice(0, 700)
        : 'Documento PDF indexado en la memoria agéntica de SEM para respaldo biomecánico.'),
  );

  const externalRef = `sem-${sourceType}-${crypto.randomUUID().slice(0, 12)}`;
  const doc = buildStandardizedEvidenceDoc({
    externalRef,
    sourceApi,
    title: finalTitle,
    journal: journalLabel,
    publishedAt: new Date().toISOString().slice(0, 10),
    pathologyTags: finalPathologies,
    muscleGroups: finalMuscles,
    keyFindings: finalKeyFindings,
    prescriptionNotes: finalPrescriptionNotes,
    citationUrl,
  });

  doc.structuredJson = {
    ...doc.structuredJson,
    sourceType,
    fileName,
    recommendedExercises: Array.isArray(synthesized?.recommendedExercises)
      ? synthesized.recommendedExercises
      : [],
    avoidOrCaution: Array.isArray(synthesized?.avoidOrCaution) ? synthesized.avoidOrCaution : [],
  };

  return {
    ...doc,
    sourceType,
    fileName,
    mimeType,
    fileSizeBytes,
    rawContentText: (extractedText || finalPrescriptionNotes).slice(0, MAX_EXTRACTED_CHARS),
  };
}

module.exports = {
  extractAndSynthesizeSource,
  fetchWebUrlText,
  extractPptxTextFromBuffer,
  stripHtmlToText,
};
