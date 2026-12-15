import { Fragment } from 'react';

function renderInline(text, keyPrefix = 'in') {
  const str = String(text || '');
  const tokens = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = regex.exec(str)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(<Fragment key={`${keyPrefix}-t-${idx++}`}>{str.slice(lastIndex, match.index)}</Fragment>);
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="rounded bg-surface px-1 py-0.5 font-mono text-[11px] text-ink"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < str.length) {
    tokens.push(<Fragment key={`${keyPrefix}-t-${idx++}`}>{str.slice(lastIndex)}</Fragment>);
  }

  return tokens.length > 0 ? tokens : str;
}

export function MarkdownRespuesta({ contenido, className = '' }) {
  const lineas = String(contenido || '').replace(/\r\n/g, '\n').split('\n');
  const bloques = [];
  let i = 0;

  while (i < lineas.length) {
    const linea = lineas[i].trimEnd();
    const trimmed = linea.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      bloques.push(<hr key={`hr-${i}`} className="my-2 border-line" />);
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const nivel = headingMatch[1].length;
      const texto = headingMatch[2];
      const cls =
        nivel <= 2
          ? 'sem-serif text-base font-semibold text-ink mt-1'
          : 'text-xs font-semibold uppercase tracking-wide text-ink mt-1';
      bloques.push(
        <p key={`h-${i}`} className={cls}>
          {renderInline(texto, `h-${i}`)}
        </p>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const texto = trimmed.replace(/^>\s?/, '');
      bloques.push(
        <blockquote
          key={`q-${i}`}
          className="border-l-2 border-accent pl-2.5 text-xs italic text-muted"
        >
          {renderInline(texto, `q-${i}`)}
        </blockquote>,
      );
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lineas.length && /^[-*]\s+/.test(lineas[i].trim())) {
        items.push(lineas[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      bloques.push(
        <ul key={`ul-${start}`} className="list-disc space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={`li-${start}-${idx}`}>{renderInline(item, `li-${start}-${idx}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lineas.length && /^\d+[.)]\s+/.test(lineas[i].trim())) {
        items.push(lineas[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      bloques.push(
        <ol key={`ol-${start}`} className="list-decimal space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={`oli-${start}-${idx}`}>{renderInline(item, `oli-${start}-${idx}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const parrafos = [];
    const start = i;
    while (
      i < lineas.length &&
      lineas[i].trim() !== '' &&
      !/^(#{1,4}\s+|[-*]\s+|\d+[.)]\s+|>\s?|---+$)/.test(lineas[i].trim())
    ) {
      parrafos.push(lineas[i].trim());
      i += 1;
    }
    bloques.push(
      <p key={`p-${start}`} className="leading-relaxed">
        {renderInline(parrafos.join(' '), `p-${start}`)}
      </p>,
    );
  }

  return <div className={`space-y-2 ${className}`}>{bloques}</div>;
}
