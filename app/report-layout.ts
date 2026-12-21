import type { Distribution, ResultCategory } from './result-data';

export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;
// Print-adapted spacing scale: smaller steps within a question, larger ones between columns.
const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
const margin = 40;
const bottom = PAGE_HEIGHT - 48;
const width = PAGE_WIDTH - 2 * margin;
const gap = spacing.xxl;
const rowTop = 0;
const rowBottom = spacing.lg;
const rowPadding = rowTop + rowBottom;
const cardWidth = (width - gap) / 2;
const chartSize = 64;
const legendOffset = chartSize + spacing.md;
const answerIndent = spacing.md;
const answerWidth = Math.min(width - answerIndent, 420);
const navy = '#062744';
const ink = '#202a34';
const muted = '#596775';
const border = '#d2d9df';
export const chartColors = ['#123b59', '#457c9f', '#8aadb9', '#b7c6d1', '#737a92', '#c2a17c'];

export type Font = { size: number; bold?: boolean };
export type Measure = (text: string, font: Font) => number;
export type Drawing =
  | { kind: 'text'; text: string; x: number; y: number; font: Font; color: string }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill: string; stroke?: string }
  | { kind: 'logo'; x: number; y: number; w: number; h: number }
  | { kind: 'chart'; x: number; y: number; w: number; h: number; counts: number[]; pie: boolean };
export type ReportPage = Drawing[];
export type ReportData = {
  groupName: string; categories: ResultCategory[]; completed: number; total: number; pie: boolean;
};
type Block = { height: number; draws: Drawing[] };

const regular = (size: number): Font => ({ size });
const bold = (size: number): Font => ({ size, bold: true });
const questionTitleFont = bold(11);
function text(text: string, x: number, y: number, font: Font, color = ink): Drawing {
  return { kind: 'text', text, x, y, font, color };
}
function rect(x: number, y: number, w: number, h: number, fill: string, stroke?: string): Drawing {
  return { kind: 'rect', x, y, w, h, fill, stroke };
}
function shift(draw: Drawing, x: number, y: number): Drawing {
  return { ...draw, x: draw.x + x, y: draw.y + y };
}

// Never discard long words, comments or line breaks.
export function wrapText(value: string, maxWidth: number, font: Font, measure: Measure): string[] {
  const lines: string[] = [];
  for (const paragraph of value.replace(/\r\n?/g, '\n').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const joined = line ? line + ' ' + word : word;
      if (measure(joined, font) <= maxWidth) { line = joined; continue; }
      if (line) { lines.push(line); line = ''; }
      for (const char of Array.from(word)) {
        if (line && measure(line + char, font) > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}

export function reportFilename(groupName: string, date = new Date()): string {
  const safe = Array.from(groupName.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .trim().replace(/[. ]+$/g, '')).slice(0, 100).join('') || 'Gruppe';
  const parts = new Intl.DateTimeFormat('de-CH', {
    timeZone: 'Europe/Zurich', day: '2-digit', month: '2-digit', year: 'numeric',
  }).formatToParts(date);
  const day = ['day', 'month', 'year'].map(type => parts.find(part => part.type === type)!.value).join('_');
  return `Umfrageauswertung_${safe}_${day}.pdf`;
}

function lines(value: string, maxWidth: number, font: Font, measure: Measure, color = ink, x = 0): Block[] {
  return wrapText(value, maxWidth, font, measure).map(line => ({
    height: font.size * 1.35, draws: [text(line, x, 0, font, color)],
  }));
}
function space(height: number): Block { return { height, draws: [] }; }
function heightOf(blocks: Block[]) { return blocks.reduce((sum, block) => sum + block.height, 0); }

type NumericColumns = { amount: number; percent: number };
function choiceBlocks(question: Distribution, pie: boolean, measure: Measure, columns: NumericColumns) {
  const inner = cardWidth;
  const count = question.options.reduce((sum, option) => sum + option.count, 0);
  const heading = lines(question.label, inner, questionTitleFont, measure, navy);
  const metadata = lines(count + (count === 1 ? ' Antwort' : ' Antworten') +
    (question.historical ? ' | Frühere Fragefassung' : ''), inner, regular(9), measure, muted);
  const body: Block[] = [space(spacing.sm)];
  const chart = (w: number, h: number): Drawing => ({
    kind: 'chart', x: 0, y: 0, w, h, counts: question.options.map(o => o.count), pie,
  });
  function legend(legendWidth: number): Block[] {
    const font = regular(9);
    const pct = question.options.map(option => count ? Math.round(option.count / count * 1000) / 10 + '%' : '0%');
    const amountRight = legendWidth - columns.percent;
    const labelX = spacing.md;
    const labelWidth = amountRight - columns.amount - labelX;
    return [
      { height: 14, draws: [
        text('Anz.', amountRight - measure('Anz.', regular(8)), 0, regular(8), muted),
        text('%', legendWidth - measure('%', regular(8)), 0, regular(8), muted),
        rect(0, 11, legendWidth, 0.6, border),
      ] },
      ...question.options.flatMap((option, index) => {
        const amount = String(option.count);
        const optionLines = lines(option.label, labelWidth, font, measure, ink, labelX);
        optionLines[0].draws.push(rect(0, 3, 6, 6, chartColors[index % chartColors.length]),
          text(amount, amountRight - measure(amount, font), 0, font),
          text(pct[index], legendWidth - measure(pct[index], font), 0, font));
        return [...optionLines, space(1.5)];
      }),
    ];
  }
  const compactLegend = legend(inner - legendOffset);
  if (count && heightOf(compactLegend) <= 156) {
    let offset = 0;
    const chartHeight = chartSize;
    // All charts start on the same baseline as the first legend row.
    // Different option counts should not make adjacent diagrams jump vertically.
    const chartTop = 14;
    const draws = [shift(chart(chartSize, chartHeight), 0, chartTop)];
    for (const block of compactLegend) {
      draws.push(...block.draws.map(draw => shift(draw, legendOffset, offset)));
      offset += block.height;
    }
    body.push({ height: Math.max(chartTop + chartHeight, offset), draws });
  } else {
    // Very long legends remain pageable instead of changing the chart's alignment or size.
    if (count) body.push({ height: chartSize + spacing.sm, draws: [chart(chartSize, chartSize)] });
    body.push(...legend(inner));
  }
  return { heading, metadata, body, label: question.label };
}

export function layoutReport(data: ReportData, measure: Measure, date = new Date()): ReportPage[] {
  const pages: ReportPage[] = [];
  let page: ReportPage = [];
  let y = margin;
  // Reserve identical numerical columns throughout the report, even when counts differ.
  const optionCounts = data.categories.flatMap(category => category.questions.flatMap(question =>
    question.kind === 'choice' ? question.options.map(option => option.count) : []));
  const columns = {
    amount: Math.max(24, measure('Anz.', regular(8)) + spacing.sm,
      ...optionCounts.map(count => measure(String(count), regular(9)) + spacing.sm)),
    percent: Math.max(32, measure('99.9%', regular(9)) + spacing.sm, measure('100%', regular(9)) + spacing.sm),
  };
  const dateLabel = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich' }).format(date);
  function add(blocks: Block[], x = margin) {
    for (const block of blocks) {
      page.push(...block.draws.map(draw => shift(draw, x, y)));
      y += block.height;
    }
  }
  function newPage() {
    page = [];
    pages.push(page);
    y = margin;
    const first = pages.length === 1;
    const logoWidth = first ? 113 : 94;
    const logoHeight = logoWidth * 725 / 2170;
    const headingWidth = width - logoWidth - spacing.xl;
    page.push({ kind: 'logo', x: PAGE_WIDTH - margin - logoWidth, y: margin - 5, w: logoWidth, h: logoHeight });
    // Align the compact running title with the centre of the smaller logo.
    if (!first) y += Math.max(0, (logoHeight - 14 * 1.35) / 2 - 2);
    add(lines('Umfrageauswertung', headingWidth, bold(first ? 23 : 14), measure, navy));
    if (first) {
      const dateText = 'Stand: ' + dateLabel;
      page.push(text(dateText, PAGE_WIDTH - margin - measure(dateText, regular(8.5)), margin + logoHeight, regular(8.5), muted));
      add(lines('Projektwochen', headingWidth, regular(11), measure, muted));
      y += 4;
      add(lines(data.groupName, headingWidth, bold(13), measure, navy));
    }
    y = Math.max(y, margin + logoHeight + (first ? 15 : 0));
    y += 5;
    page.push(rect(margin, y, width, 1, navy));
    y += 12;
    if (first) {
      const rate = data.total ? Math.round(data.completed / data.total * 100) : 0;
      const rateText = `Rücklaufquote: ${rate}%`;
      const rateFont = bold(11);
      const summaryY = y;
      add(lines(`${data.completed} von ${data.total} Teilnehmenden haben geantwortet.`,
        width - measure(rateText, rateFont) - spacing.xl, regular(11), measure));
      page.push(text(rateText, PAGE_WIDTH - margin - measure(rateText, rateFont), summaryY, rateFont, navy));
      page.push(rect(margin, y + 8, width, 0.6, border));
      y += 20;
    }
  }
  function ensure(h: number) { if (y + h > bottom) newPage(); }
  function beginSection(label: string, minContent = 45, separate = false) {
    const heading = lines(label, width, bold(14), measure, navy);
    const previousPage = page;
    ensure(heightOf(heading) + 10 + minContent + (separate ? 15 : 0));
    if (separate && page === previousPage) {
      page.push(rect(margin, y + 2, width, 0.6, border));
      y += 15;
    }
    for (const block of heading) { ensure(block.height); add([block]); }
    y += 10;
  }
  newPage();
  let hasQuestions = false;
  for (const category of data.categories) {
    if (!category.questions.length) continue;
    const separate = hasQuestions;
    hasQuestions = true;
    let first = true;
    function startQuestion(needed: number) {
      if (first) {
        beginSection(category.title, needed, separate);
        first = false;
      } else ensure(needed);
    }
    for (let index = 0; index < category.questions.length; index++) {
      const question = category.questions[index];
      if (question.kind === 'choice') {
        // Preserve the catalogue order; pair only neighbouring choice questions
        // from the same chapter instead of moving free-text questions elsewhere.
        const pair = [choiceBlocks(question, data.pie, measure, columns)];
        const next = category.questions[index + 1];
        if (next?.kind === 'choice') {
          pair.push(choiceBlocks(next, data.pie, measure, columns));
          index++;
        }
        const headingHeight = Math.max(...pair.map(choice => heightOf(choice.heading)));
        const metadataHeight = Math.max(...pair.map(choice => heightOf(choice.metadata)));
        // Only align normal-length headings. An exceptionally long question must
        // not leave a page-sized spacer that could never fit on any page.
        const row = pair.map(choice => [...choice.heading,
          ...(headingHeight <= 100 ? [space(headingHeight - heightOf(choice.heading))] : []),
          ...choice.metadata, space(metadataHeight - heightOf(choice.metadata)), ...choice.body]);
        const fullHeight = Math.max(...row.map(heightOf)) + rowPadding;
        // A normal pair stays together. Oversized cards continue without losing any legend text.
        startQuestion(fullHeight < bottom - 165 ? fullHeight : 150);
        while (row.some(blocks => blocks.length)) {
          ensure(Math.min(150, Math.max(...row.map(heightOf)) + rowPadding));
          const available = bottom - y - rowPadding;
          const chunks = row.map(blocks => {
            const chunk: Block[] = [];
            let h = 0;
            while (blocks.length && h + blocks[0].height <= available) {
              const next = blocks.shift()!;
              chunk.push(next);
              h += next.height;
            }
            return chunk;
          });
          const h = Math.max(...chunks.map(heightOf)) + rowPadding;
          chunks.forEach((chunk, col) => {
            if (!chunk.length) return;
            const x = margin + col * (cardWidth + gap);
            let offset = y + rowTop;
            for (const block of chunk) {
              page.push(...block.draws.map(draw => shift(draw, x, offset)));
              offset += block.height;
            }
          });
          y += h;
          if (row.some(blocks => blocks.length)) {
            newPage();
            row.forEach((blocks, col) => {
              if (blocks.length) blocks.unshift(
                ...lines(pair[col].label, cardWidth, bold(9), measure, muted).slice(0, 2),
                space(5),
              );
            });
          }
        }
      } else {
        const heading = [
          ...lines(question.label, width, questionTitleFont, measure, navy),
          ...lines(`${question.answers.length} ${question.answers.length === 1 ? 'Freitextantwort' : 'Freitextantworten'} | ${question.skipped} ohne Antwort` +
            (question.historical ? ' | Frühere Fragefassung' : ''), width, regular(9), measure, muted),
        ];
        const answerBlocks = question.answers.map(answer => lines(answer, answerWidth, regular(10.5), measure));
        const entireQuestion = heightOf(heading) + 6 +
          (answerBlocks.length ? answerBlocks.reduce((sum, blocks) => sum + heightOf(blocks) + 5, 0) : 18);
        // Short questions stay together; long lists may continue on following pages.
        const needed = entireQuestion < bottom - 145 ? entireQuestion : Math.min(heightOf(heading) + 30, 100);
        startQuestion(needed);
        y += 2;
        for (const block of heading) { ensure(block.height); add([block]); }
        y += 4;
        function continueQuestion() {
          newPage();
          const continuation = lines(question.label, width, questionTitleFont, measure, navy);
          add(continuation.slice(0, 2));
          y += 5;
        }
        if (!question.answers.length) {
          ensure(18);
          add(lines('Keine Freitextantworten abgegeben.', width, regular(10), measure, muted));
        }
        for (const blocks of answerBlocks) {
          const h = heightOf(blocks) + 5;
          if (h < bottom - 145 && y + h > bottom) continueQuestion();
          let firstChunk = true;
          while (blocks.length) {
            if (y + 20 > bottom) continueQuestion();
            const chunk: Block[] = [];
            let used = 0;
            while (blocks.length && y + used + blocks[0].height + 4 <= bottom) {
              const block = blocks.shift()!;
              chunk.push(block);
              used += block.height;
            }
            if (firstChunk) page.push(text('•', margin, y, regular(10.5), muted));
            add(chunk, margin + answerIndent);
            y += 5;
            firstChunk = false;
            if (blocks.length) continueQuestion();
          }
        }
        y += 13;
      }
    }
  }
  if (!hasQuestions) add(lines('Noch keine Antworten vorhanden.', width, regular(12), measure));
  pages.forEach((p, index) => {
    const label = `Seite ${index + 1} von ${pages.length}`;
    p.push(rect(margin, PAGE_HEIGHT - 36, width, 0.6, border));
    p.push(text(label, PAGE_WIDTH - margin - measure(label, regular(9)), PAGE_HEIGHT - 26, regular(9), muted));
  });
  return pages;
}
