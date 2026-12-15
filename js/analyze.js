// 업로드 파일 자동 분석 — 모든 처리는 브라우저 안에서만 한다(파일이 서버로 가지 않음).
// ① 카테고리 자동 분류 ② 기술 태그 추출 ③ 비밀키 노출 검사 ④ 위험 코드 검사 ⑤ 가격 추천

const TEXT_EXT = new Set(['html','htm','css','scss','js','mjs','cjs','ts','tsx','jsx','vue','svelte','astro','json','jsonl','md','mdc','txt','py','gs','sh','ps1','bat','lua','luau','gd','cs','glsl','frag','vert','csv','tsv','yml','yaml','toml','env','prompt','xml','svg','sql','ini']);
const IMAGE_EXT = new Set(['png','jpg','jpeg','webp','gif','svg','avif']);
const MAX_READ = 300 * 1024; // 파일당 최대 300KB까지만 읽는다

const TECH = [
  ['React', /\bfrom ['"]react['"]|\.jsx\b|\.tsx\b/i], ['Vue', /\.vue\b|from ['"]vue['"]/i],
  ['Svelte', /\.svelte\b/i], ['Next.js', /next\.config|from ['"]next\//i],
  ['TypeScript', /\.tsx?\b/i], ['Python', /\.py\b/i], ['Apps Script', /SpreadsheetApp|\.gs\b/],
  ['Tailwind', /tailwind/i], ['Three.js', /from ['"]three['"]|THREE\./], ['Phaser', /phaser/i],
  ['Canvas', /getContext\(['"]2d['"]\)/], ['WebGL', /webgl|\.glsl\b/i],
  ['Supabase', /supabase/i], ['Firebase', /firebase/i], ['Luau', /\.luau?\b|game:GetService/],
  ['MCP', /modelcontextprotocol|mcp/i], ['Claude 스킬', /SKILL\.md/i], ['CSV', /\.csv\b/i]
];

// 커밋하면 안 되는 비밀값 패턴
const SECRETS = [
  ['OpenAI 키', /sk-(?:proj-)?[A-Za-z0-9_-]{20,}/],
  ['Anthropic 키', /sk-ant-[A-Za-z0-9_-]{20,}/],
  ['AWS 키', /AKIA[0-9A-Z]{16}/],
  ['Google API 키', /AIza[0-9A-Za-z_-]{35}/],
  ['GitHub 토큰', /gh[pousr]_[A-Za-z0-9]{30,}/],
  ['Supabase 서비스 키', /sb_secret_[A-Za-z0-9_-]{10,}|service_role/],
  ['Slack 토큰', /xox[abpr]-[A-Za-z0-9-]{10,}/],
  ['개인 키', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['비밀번호 직접 입력', /(?:password|passwd|pwd)\s*[:=]\s*['"][^'"\s]{4,}['"]/i]
];

// 막지는 않지만 구매자에게 알려야 하는 동작
const RISKY = [
  ['문자열을 코드로 실행(eval)', /\beval\s*\(|new Function\s*\(/],
  ['시스템 명령 실행', /child_process|\bexecSync\s*\(|subprocess\.(?:run|call|Popen)|os\.system\s*\(/],
  ['파일·폴더 삭제', /rm\s+-rf\s|fs\.(?:rm|rmdir|unlink)(?:Sync)?\s*\(|shutil\.rmtree/],
  ['인터넷에서 받은 스크립트 바로 실행', /(?:curl|wget)[^\n|]*\|\s*(?:ba)?sh|iwr[^\n|]*\|\s*iex/i],
  ['쿠키 읽기', /document\.cookie/]
];

const ext = (name) => (name.split('.').pop() || '').toLowerCase();

async function readText(file) {
  const slice = file.size > MAX_READ ? file.slice(0, MAX_READ) : file;
  return slice.text();
}

export async function analyzeFiles(fileList, catalog) {
  const files = [...fileList];
  const report = {
    fileCount: files.length, totalBytes: 0, lines: 0,
    textFiles: [], images: [], secrets: [], envFiles: [], risky: [],
    tags: [], scores: {}, category: null, confidence: 0, previewCode: null
  };
  let corpus = '';

  for (const f of files) {
    const path = f.webkitRelativePath || f.name;
    const e = ext(f.name);
    report.totalBytes += f.size;
    if (/(^|\/)\.env(\.|$)/.test(path) || e === 'env') report.envFiles.push(path);
    if (IMAGE_EXT.has(e)) report.images.push(f);
    if (TEXT_EXT.has(e) && e !== 'svg') {
      const text = await readText(f);
      const lineCount = text.split('\n').length;
      report.lines += lineCount;
      report.textFiles.push({ path, ext: e, lines: lineCount, text });
      corpus += '\n' + path + '\n' + text.slice(0, 20000);
      for (const [label, re] of SECRETS) {
        const m = text.match(re);
        if (m) report.secrets.push({ path, label, line: text.slice(0, m.index).split('\n').length });
      }
      for (const [label, re] of RISKY) {
        const m = text.match(re);
        if (m) report.risky.push({ path, label, line: text.slice(0, m.index).split('\n').length });
      }
    } else {
      corpus += '\n' + path;
    }
  }

  // 카테고리 점수: 확장자 비중 + 키워드
  const lower = corpus.toLowerCase();
  for (const c of catalog.categories) {
    let s = 0;
    for (const f of files) if (c.extensions.includes(ext(f.name))) s += 3;
    for (const k of c.keywords) if (lower.includes(k.toLowerCase())) s += 2;
    report.scores[c.id] = s;
  }
  // 이미지가 대부분이면 이미지 에셋 쪽으로
  if (files.length && report.images.length / files.length > 0.7) report.scores['image-asset'] += 20;
  if (report.textFiles.some((t) => ['csv', 'tsv', 'jsonl'].includes(t.ext) && t.lines > 200)) report.scores['dataset'] += 10;

  const ranked = Object.entries(report.scores).sort((a, b) => b[1] - a[1]);
  const total = ranked.reduce((n, [, v]) => n + v, 0);
  if (ranked[0] && ranked[0][1] > 0) {
    report.category = ranked[0][0];
    report.confidence = Math.round((ranked[0][1] / total) * 100);
  }
  report.ranked = ranked.filter(([, v]) => v > 0).slice(0, 3);

  report.tags = TECH.filter(([, re]) => re.test(corpus)).map(([t]) => t).slice(0, 6);

  // 미리보기 코드: 가장 대표적인 텍스트 파일 앞부분(비밀값 가림)
  const main = report.textFiles.find((t) => /(^|\/)(index|main|app)\.\w+$/i.test(t.path)) || report.textFiles.find((t) => t.ext !== 'json') || report.textFiles[0];
  if (main) report.previewCode = { lang: main.ext, text: mask(main.text.split('\n').slice(0, 24).join('\n')).slice(0, 1500) };

  return report;
}

export function mask(text) {
  return SECRETS.reduce((t, [, re]) => t.replace(new RegExp(re.source, re.flags + (re.flags.includes('g') ? '' : 'g')), '••••(가림)'), text);
}

// 가격 추천 — 카테고리 기본 가격대 × 작업량, 비슷한 상품 가격 중앙값과 섞는다
export function recommendPrice(report, category, similarPrices = []) {
  const [lo, hi] = category.price;
  const work = Math.min(1, Math.log10(1 + report.lines / 50 + report.images.length / 4 + report.fileCount / 10) / 2);
  let mid = lo + (hi - lo) * work;
  let basis = `${category.name} 기본 가격대 ${won(lo)}~${won(hi)}에 작업량(파일 ${report.fileCount}개, 코드 ${report.lines.toLocaleString()}줄)을 반영했어요.`;
  if (similarPrices.length >= 3) {
    const sorted = [...similarPrices].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    mid = mid * 0.6 + median * 0.4;
    basis += ` 같은 카테고리 상품 ${similarPrices.length}개의 가격 중앙값(${won(median)})도 함께 봤어요.`;
  }
  const r = (v) => Math.max(1000, Math.round(v / 1000) * 1000);
  return { low: r(mid * 0.75), mid: r(mid), high: r(mid * 1.3), basis };
}

export const won = (n) => '₩' + Number(n).toLocaleString('ko-KR');

// 미리보기 이미지를 작게 줄여 저장(원본은 저장하지 않음)
export async function thumbnail(file, size = 480) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, size / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', 0.8);
}
