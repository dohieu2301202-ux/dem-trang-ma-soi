// Tạo nhân vật SVG riêng (phong cách chibi) từ các thông số ngẫu nhiên
const AV = {
  skins: ['#ffe0c2', '#f8cfa4', '#e8b086', '#c98e62', '#9c6643', '#6e452b'],
  hairs: ['#2b1d16', '#5a3825', '#a0522d', '#e2b65a', '#d9d9d9', '#c0392b', '#6c3ec9', '#2e86c1'],
  shirts: ['#e74c3c', '#3498db', '#2ecc71', '#9b59b6', '#f39c12', '#1abc9c', '#e84393', '#34495e', '#d35400', '#16a085'],
};

function avatarSVG(a, opts = {}) {
  a = a || { skin: 0, hair: 0, hairStyle: 0, shirt: 0, acc: 0, eyes: 0 };
  const skin = AV.skins[a.skin % 6], hair = AV.hairs[a.hair % 8], shirt = AV.shirts[a.shirt % 10];
  const dead = opts.dead;
  const hairStyles = [
    `<path d="M26 44 Q26 18 50 18 Q74 18 74 44 Q68 30 50 30 Q32 30 26 44Z" fill="${hair}"/>`,
    `<path d="M24 50 Q22 16 50 16 Q78 16 76 50 L72 40 Q66 26 50 27 Q34 26 28 40Z" fill="${hair}"/><path d="M24 50 Q22 62 27 70 L30 46Z M76 50 Q78 62 73 70 L70 46Z" fill="${hair}"/>`,
    `<path d="M27 42 L30 20 L38 28 L44 14 L50 26 L57 13 L62 27 L70 19 L73 42 Q62 30 50 31 Q38 30 27 42Z" fill="${hair}"/>`,
    `<path d="M26 44 Q24 16 50 16 Q76 16 74 44 Q60 22 40 34 Q32 38 26 44Z" fill="${hair}"/><circle cx="50" cy="13" r="7" fill="${hair}"/>`,
    `<path d="M28 40 Q30 22 50 22 Q70 22 72 40 Q50 32 28 40Z" fill="${hair}"/>`,
  ];
  const eyesSet = dead
    ? `<path d="M37 45 l6 6 M43 45 l-6 6 M57 45 l6 6 M63 45 l-6 6" stroke="#333" stroke-width="2.4" stroke-linecap="round"/>`
    : [
      `<circle cx="40" cy="48" r="3.6" fill="#222"/><circle cx="60" cy="48" r="3.6" fill="#222"/><circle cx="41.2" cy="46.8" r="1.2" fill="#fff"/><circle cx="61.2" cy="46.8" r="1.2" fill="#fff"/>`,
      `<path d="M35 48 q5 -5 10 0 M55 48 q5 -5 10 0" stroke="#222" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
      `<ellipse cx="40" cy="48" rx="3" ry="4.4" fill="#222"/><ellipse cx="60" cy="48" rx="3" ry="4.4" fill="#222"/><circle cx="41" cy="46.5" r="1.2" fill="#fff"/><circle cx="61" cy="46.5" r="1.2" fill="#fff"/>`,
      `<circle cx="40" cy="48" r="4.5" fill="#fff" stroke="#222" stroke-width="1.5"/><circle cx="60" cy="48" r="4.5" fill="#fff" stroke="#222" stroke-width="1.5"/><circle cx="40.5" cy="48.5" r="2.2" fill="#222"/><circle cx="60.5" cy="48.5" r="2.2" fill="#222"/>`,
    ][a.eyes % 4];
  const mouth = dead ? `<path d="M44 60 q6 -4 12 0" stroke="#7a3b2e" stroke-width="2.2" fill="none" stroke-linecap="round"/>` : `<path d="M43 58 q7 6 14 0" stroke="#7a3b2e" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  const accs = [
    '',
    `<rect x="31" y="42" width="16" height="11" rx="5" fill="none" stroke="#222" stroke-width="2"/><rect x="53" y="42" width="16" height="11" rx="5" fill="none" stroke="#222" stroke-width="2"/><path d="M47 47 h6" stroke="#222" stroke-width="2"/>`,
    `<path d="M24 32 Q50 2 76 32 Z" fill="${shirt}"/><rect x="20" y="30" width="60" height="6" rx="3" fill="${shirt}" filter="brightness(.8)"/>`,
    `<path d="M30 26 L36 12 L44 22 L50 8 L56 22 L64 12 L70 26 Z" fill="#f1c40f" stroke="#d4a10a" stroke-width="1.5"/>`,
    `<path d="M36 64 q14 8 28 0" fill="none" stroke="${hair}" stroke-width="5" stroke-linecap="round"/>`,
    `<circle cx="70" cy="30" r="6" fill="#ff7eb6"/><circle cx="64" cy="26" r="4" fill="#ff9ccb"/><circle cx="75" cy="25" r="4" fill="#ff9ccb"/>`,
  ][a.acc % 6];
  const cheeks = dead ? '' : `<ellipse cx="34" cy="56" rx="4" ry="2.5" fill="#ff8a8a" opacity=".45"/><ellipse cx="66" cy="56" rx="4" ry="2.5" fill="#ff8a8a" opacity=".45"/>`;
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="${dead ? 'is-dead' : ''}">
    <path d="M18 100 Q18 74 50 72 Q82 74 82 100Z" fill="${shirt}"/>
    <path d="M42 72 L50 82 L58 72" fill="#fff" opacity=".85"/>
    <rect x="44" y="64" width="12" height="10" fill="${skin}"/>
    <ellipse cx="27" cy="50" rx="5" ry="7" fill="${skin}"/><ellipse cx="73" cy="50" rx="5" ry="7" fill="${skin}"/>
    <ellipse cx="50" cy="46" rx="24" ry="25" fill="${skin}"/>
    ${hairStyles[a.hairStyle % 5]}${eyesSet}${cheeks}${mouth}${accs}
    ${dead ? '<path d="M38 10 q12 -8 24 0" stroke="#fff6a8" stroke-width="3" fill="none" opacity=".9"/>' : ''}
  </svg>`;
}

function randomAvatar() {
  const r = (n) => Math.floor(Math.random() * n);
  return { skin: r(6), hair: r(8), hairStyle: r(5), shirt: r(10), acc: r(6), eyes: r(4) };
}
