// 명함 글자 -> 항목 나누기, 항목 -> vCard
const RE = {
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
  url: /(?:https?:\/\/|www\.)[^\s,|]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|kr|io|ai)\b(?:\/\S*)?/i,
  phone: /(?:\+\s?82[\s.)-]*(?:\(0\))?\s*\d{1,2}|\(?0\d{1,2}\)?)[\s.)-]*\d{3,4}[\s.-]*\d{4}(?!\d)|(?<!\d)1[5-9]\d{2}[\s.-]?\d{4}(?!\d)/g,
  address: /(?:특별시|광역시|특별자치|경기도|강원도|충청|전라|경상|제주|^(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남)\s)|[가-힣]+\d*(?:로|길)\s?\d+/,
  company: /\(주\)|㈜|\(유\)|\(재\)|\(사\)|주식회사|병원|의원|내과|치과|한의원|약국|농협|축협|수협|은행|협회|학회|재단|대학|학교|법인|센터|연구소|연구원|공사|공단|그룹|상사|전자|건설|산업|출판|신문|디자인|\b(?:inc|co|ltd|corp|llc|company|group)\b/i,
  dept: /(?:본부|사업부|부서|팀|실|국|과|파트|지점|지사|영업부|총무부|관리부|기획부|개발부|마케팅부)$/
};
const TITLES = '대표이사 부사장 대표원장 부원장 이사장 본부장 센터장 연구소장 지점장 지사장 총괄 사장 회장 부회장 전무이사 상무이사 전무 상무 이사 부장 차장 과장 대리 주임 사원 팀장 실장 국장 소장 원장 대표 교수 박사 변호사 세무사 회계사 간호사 의사 매니저 책임 선임 수석 연구원 조합장 디자이너 편집장 기자'.split(' ').sort((a, b) => b.length - a.length);
const TITLE_RE = new RegExp('^(?:[가-힣A-Za-z·/&]{0,8}\\s?)?(?:' + TITLES.join('|') + ')$');
const EN_TITLE = /\b(?:ceo|cto|cfo|coo|president|director|manager|engineer|designer|professor|partner|chief|head|lead)\b/i;
const SURNAME = '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용';

const isName = s => {
  const t = s.replace(/\s/g, '');
  return /^[가-힣]{2,4}$/.test(t) && SURNAME.includes(t[0]) &&
    !TITLE_RE.test(t) && !RE.company.test(t) && !RE.dept.test(t);
};

function fixPhone(s) {
  const d = s.replace(/\(0\)/, '').replace(/\D/g, '').replace(/^82(?=\d{8,10}$)/, '0').replace(/^00/, '0');
  if (/^1\d{7}$/.test(d)) return d.slice(0, 4) + '-' + d.slice(4);
  const a = d.startsWith('02') ? 2 : 3;
  return d.slice(0, a) + '-' + d.slice(a, -4) + '-' + d.slice(-4);
}

function parseCard(text) {
  const r = { name: '', company: '', dept: '', title: '', mobile: '', phone: '', fax: '', email: '', address: '', url: '', rest: [] };
  let lines = [];
  for (let line of text.split(/\r?\n/)) {
    const em = line.match(RE.email);
    if (em) { if (!r.email) r.email = em[0]; line = line.replace(em[0], ' '); }
    const ur = line.match(RE.url);
    if (ur) { if (!r.url) r.url = ur[0]; line = line.replace(ur[0], ' '); }
    let prev = 0, out = '', hit = !!(em || ur);
    for (const m of line.matchAll(RE.phone)) {
      hit = true;
      const before = line.slice(prev, m.index), n = fixPhone(m[0]);
      const key = /(?:팩스|fax|(?:^|[^a-z])f)[\s.:)\]]*$/i.test(before) ? 'fax' : /^01\d/.test(n) ? 'mobile' : 'phone';
      if (!r[key]) r[key] = n; else r.rest.push(n);
      out += before + ' '; prev = m.index + m[0].length;
    }
    line = out + line.slice(prev);
    if (hit) line = line.replace(/(?:휴대폰|핸드폰|전화|대표전화|직통|팩스|이메일|홈페이지|\b(?:tel|fax|mobile|phone|cell|e-?mail|web|homepage|[tfmehpw])\b)/gi, ' ').replace(/[|:.,/\s·()-]+$/g, '').replace(/^[|:.,/\s·)-]+/g, '');
    // '홍 길 동'처럼 한 글자씩 띄운 이름 붙이기
    line = line.trim().replace(/(^|\s)([가-힣])\s+([가-힣])\s+([가-힣])(?=\s|$)/, '$1$2$3$4');
    if (line) lines.push(line);
  }
  // 주소 (다음 줄이 층/호/건물이면 이어 붙임)
  const ai = lines.findIndex(l => RE.address.test(l));
  if (ai >= 0) {
    r.address = lines[ai].replace(/^(?:주소|address|add?r?)[\s.:]+/i, '');
    let n = 1;
    if (lines[ai + 1] && /\d+\s?(?:층|호|동)|빌딩|타워/.test(lines[ai + 1]) && !isName(lines[ai + 1])) { r.address += ' ' + lines[ai + 1]; n = 2; }
    lines.splice(ai, n);
  }
  // 이름, 직책 (같은 줄에 함께 있는 경우 포함)
  const left = [];
  for (const l of lines) {
    const w = l.split(/[\s|/,]+/).filter(Boolean);
    let done = false;
    if (!r.name && isName(l)) { r.name = l.replace(/\s/g, ''); done = true; }
    for (let i = 1; !done && i < w.length; i++) {
      const a = w.slice(0, i).join(' '), b = w.slice(i).join(' ');
      for (const [n, t] of [[a, b], [b, a]]) {
        if (!done && !r.name && isName(n) && (TITLE_RE.test(t) || EN_TITLE.test(t))) { r.name = n.replace(/\s/g, ''); r.title = r.title || t; done = true; }
      }
    }
    if (!done && !r.title && !RE.company.test(l) && (TITLE_RE.test(l) || EN_TITLE.test(l))) { r.title = l; done = true; }
    if (!done) left.push(l);
  }
  for (const l of left) {
    if (!r.company && RE.company.test(l)) r.company = l;
    else if (!r.dept && RE.dept.test(l)) r.dept = l;
    else if (!r.name && /^[A-Z][a-zA-Z.-]+(?:\s[A-Z][a-zA-Z.-]*){1,2}$/.test(l)) r.name = l;
    else r.rest.push(l);
  }
  return r;
}

function toVCard(c) {
  const e = s => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:;${e(c.name)};;;`, `FN:${e(c.name || c.company)}`];
  if (c.company || c.dept) L.push(`ORG:${e(c.company)}${c.dept ? ';' + e(c.dept) : ''}`);
  if (!c.name) L.push('X-ABShowAs:COMPANY');
  if (c.title) L.push('TITLE:' + e(c.title));
  if (c.mobile) L.push('TEL;TYPE=CELL:' + e(c.mobile));
  if (c.phone) L.push('TEL;TYPE=WORK,VOICE:' + e(c.phone));
  if (c.fax) L.push('TEL;TYPE=WORK,FAX:' + e(c.fax));
  if (c.email) L.push('EMAIL;TYPE=WORK:' + e(c.email));
  if (c.address) L.push(`ADR;TYPE=WORK:;;${e(c.address)};;;;`);
  if (c.url) L.push('URL;TYPE=WORK:' + (/^https?:/i.test(c.url) ? c.url : 'http://' + c.url));
  L.push('END:VCARD');
  return L.join('\r\n') + '\r\n';
}
