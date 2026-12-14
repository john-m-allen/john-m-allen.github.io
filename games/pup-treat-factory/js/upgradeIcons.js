// Unique Cookie-Clicker-inspired cartoon SVG icons for every Pup (24) and Factory (16) upgrade
(function (root) {
  let gradSeq = 0;
  function svgWrap(bgTop, bgBot, inner) {
    const gid = `ug_${++gradSeq}`;
    return `<svg viewBox="0 0 64 64" width="48" height="48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${bgTop}"/>
          <stop offset="100%" stop-color="${bgBot}"/>
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#${gid})" stroke="#1e293b" stroke-width="3"/>
      ${inner}
    </svg>`;
  }

  // Build unique icon definitions keyed by `${pupId}-${key}` or factory `id`
  const ICONS = {
    // --- CHASE (4) ---
    'chase-autoEat': svgWrap('#93c5fd', '#2563eb', `
      <ellipse cx="32" cy="43" rx="18" ry="8" fill="#ffffff" stroke="#1e293b" stroke-width="2.5"/>
      <path d="M22 25 C22 16, 42 16, 42 25 Z" fill="#ef4444" stroke="#1e293b" stroke-width="2.5"/>
      <rect x="20" y="25" width="24" height="5" rx="2" fill="#1e3a8a" stroke="#1e293b" stroke-width="2"/>
      <line x1="15" y1="18" x2="10" y2="14" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
      <line x1="49" y1="18" x2="54" y2="14" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
      <circle cx="32" cy="41" r="4" fill="#f59e0b" stroke="#1e293b" stroke-width="2"/>
    `),
    'chase-fasterEat': svgWrap('#bfdbfe', '#1d4ed8', `
      <polygon points="35,10 19,34 31,34 27,54 45,28 33,28" fill="#fde047" stroke="#1e293b" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="17" cy="20" r="3" fill="#ffffff"/>
      <circle cx="48" cy="44" r="3" fill="#ffffff"/>
    `),
    'chase-multiBite': svgWrap('#dbeafe', '#3b82f6', `
      <g transform="rotate(-18 26 28)">
        <rect x="14" y="24" width="24" height="8" rx="3" fill="#fbbf24" stroke="#1e293b" stroke-width="2.2"/>
        <circle cx="14" cy="24" r="4" fill="#fde68a" stroke="#1e293b" stroke-width="2"/>
        <circle cx="14" cy="32" r="4" fill="#fde68a" stroke="#1e293b" stroke-width="2"/>
        <circle cx="38" cy="24" r="4" fill="#fde68a" stroke="#1e293b" stroke-width="2"/>
        <circle cx="38" cy="32" r="4" fill="#fde68a" stroke="#1e293b" stroke-width="2"/>
      </g>
      <g transform="rotate(18 38 38)">
        <rect x="26" y="34" width="24" height="8" rx="3" fill="#f59e0b" stroke="#1e293b" stroke-width="2.2"/>
        <circle cx="26" cy="34" r="4" fill="#fde68a" stroke="#1e293b" stroke-width="2"/>
        <circle cx="26" cy="42" r="4" fill="#fde68a" stroke="#1e293b" stroke-width="2"/>
        <circle cx="50" cy="34" r="4" fill="#fde68a" stroke="#1e293b" stroke-width="2"/>
        <circle cx="50" cy="42" r="4" fill="#fde68a" stroke="#1e293b" stroke-width="2"/>
      </g>
    `),
    'chase-treatPower': svgWrap('#fef08a', '#1e40af', `
      <polygon points="32,10 38,24 53,25 41,35 45,50 32,42 19,50 23,35 11,25 26,24" fill="#facc15" stroke="#1e293b" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="32" cy="31" r="6" fill="#2563eb" stroke="#1e293b" stroke-width="2"/>
    `),
    'chase-mighty': svgWrap('#fef08a', '#1d4ed8', `
      <polygon points="32,8 39,23 55,24 42,35 46,52 32,43 18,52 22,35 9,24 25,23" fill="#fde047" stroke="#1e293b" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="34,19 25,33 32,33 30,45 40,30 33,30" fill="#38bdf8" stroke="#1e293b" stroke-width="1.8" stroke-linejoin="round"/>
    `),

    // --- MARSHALL (5) ---
    'marshall-autoEat': svgWrap('#fecaca', '#dc2626', `
      <path d="M16 42 C16 49, 48 49, 48 42 L44 33 L20 33 Z" fill="#ef4444" stroke="#1e293b" stroke-width="2.5"/>
      <circle cx="26" cy="40" r="2.2" fill="#1e293b"/>
      <circle cx="36" cy="39" r="2" fill="#1e293b"/>
      <path d="M25 28 C25 18, 39 18, 39 28" fill="#fb923c" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="32" cy="26" r="4" fill="#fde047"/>
    `),
    'marshall-fasterEat': svgWrap('#fee2e2', '#b91c1c', `
      <line x1="20" y1="50" x2="36" y2="14" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/>
      <line x1="29" y1="52" x2="45" y2="16" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/>
      <line x1="24" y1="42" x2="33" y2="44" stroke="#1e293b" stroke-width="3"/>
      <line x1="28" y1="32" x2="37" y2="34" stroke="#1e293b" stroke-width="3"/>
      <line x1="32" y1="22" x2="41" y2="24" stroke="#1e293b" stroke-width="3"/>
    `),
    'marshall-multiBite': svgWrap('#fca5a5', '#ef4444', `
      <rect x="24" y="20" width="16" height="28" rx="4" fill="#dc2626" stroke="#1e293b" stroke-width="2.5"/>
      <path d="M22 20 C22 12, 42 12, 42 20 Z" fill="#facc15" stroke="#1e293b" stroke-width="2.2"/>
      <rect x="17" y="28" width="7" height="6" rx="2" fill="#cbd5e1" stroke="#1e293b" stroke-width="2"/>
      <rect x="40" y="28" width="7" height="6" rx="2" fill="#cbd5e1" stroke="#1e293b" stroke-width="2"/>
      <circle cx="32" cy="34" r="4" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
    `),
    'marshall-treatPower': svgWrap('#ffffff', '#ef4444', `
      <rect x="16" y="25" width="32" height="14" rx="6" fill="#fef3c7" stroke="#1e293b" stroke-width="2.5"/>
      <circle cx="24" cy="31" r="2.5" fill="#1e293b"/>
      <circle cx="33" cy="35" r="2.2" fill="#1e293b"/>
      <circle cx="40" cy="29" r="2.5" fill="#1e293b"/>
      <path d="M32 13 L35 20 L42 20 L36 24 L38 30 L32 26 L26 30 L28 24 L22 20 L29 20 Z" fill="#fde047" stroke="#1e293b" stroke-width="1.8"/>
    `),
    'marshall-mighty': svgWrap('#fed7aa', '#dc2626', `
      <path d="M32 11 C40 20, 48 28, 46 39 C44 48, 37 52, 32 52 C27 52, 20 48, 18 39 C16 28, 24 20, 32 11 Z" fill="#f97316" stroke="#1e293b" stroke-width="2.5"/>
      <path d="M32 21 C37 27, 41 33, 39 41 C37 46, 34 48, 32 48 C30 48, 27 46, 25 41 C23 33, 27 27, 32 21 Z" fill="#fde047" stroke="#1e293b" stroke-width="1.8"/>
      <circle cx="32" cy="36" r="3.5" fill="#ef4444"/>
    `),

    // --- SKYE (5) ---
    'skye-autoEat': svgWrap('#fbcfe8', '#db2777', `
      <ellipse cx="32" cy="40" rx="14" ry="8" fill="#ec4899" stroke="#1e293b" stroke-width="2.3"/>
      <path d="M18 36 C10 26, 20 18, 28 31" fill="#ffffff" stroke="#1e293b" stroke-width="2.2"/>
      <path d="M46 36 C54 26, 44 18, 36 31" fill="#ffffff" stroke="#1e293b" stroke-width="2.2"/>
      <rect x="26" y="16" width="12" height="4" rx="2" fill="#67e8f9" stroke="#1e293b" stroke-width="1.8"/>
      <line x1="32" y1="20" x2="32" y2="32" stroke="#1e293b" stroke-width="2.5"/>
    `),
    'skye-fasterEat': svgWrap('#fce7f3', '#ec4899', `
      <circle cx="32" cy="32" r="6" fill="#fde047" stroke="#1e293b" stroke-width="2.3"/>
      <ellipse cx="32" cy="17" rx="5" ry="10" fill="#67e8f9" stroke="#1e293b" stroke-width="2.2"/>
      <ellipse cx="32" cy="47" rx="5" ry="10" fill="#67e8f9" stroke="#1e293b" stroke-width="2.2"/>
      <ellipse cx="17" cy="32" rx="10" ry="5" fill="#f472b6" stroke="#1e293b" stroke-width="2.2"/>
      <ellipse cx="47" cy="32" rx="10" ry="5" fill="#f472b6" stroke="#1e293b" stroke-width="2.2"/>
    `),
    'skye-multiBite': svgWrap('#bae6fd', '#ec4899', `
      <path d="M16 40 C16 33, 24 30, 29 33 C32 25, 44 27, 45 35 C50 36, 51 44, 44 45 L19 45 C14 45, 13 40, 16 40 Z" fill="#ffffff" stroke="#1e293b" stroke-width="2.3"/>
      <circle cx="26" cy="20" r="5" fill="#fbbf24" stroke="#1e293b" stroke-width="2"/>
      <circle cx="39" cy="18" r="5" fill="#f472b6" stroke="#1e293b" stroke-width="2"/>
    `),
    'skye-treatPower': svgWrap('#fdf2f8', '#be185d', `
      <circle cx="27" cy="34" r="9" fill="#f43f5e" stroke="#1e293b" stroke-width="2.3"/>
      <circle cx="38" cy="36" r="8" fill="#ec4899" stroke="#1e293b" stroke-width="2.3"/>
      <path d="M26 24 C29 16, 37 16, 40 24" fill="#4ade80" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="24" cy="32" r="2" fill="#ffffff"/>
    `),
    'skye-mighty': svgWrap('#fbcfe8', '#9d174d', `
      <path d="M12 24 C22 20, 28 28, 30 35 L16 39 C11 36, 9 28, 12 24 Z" fill="#f9a8d4" stroke="#1e293b" stroke-width="2.3"/>
      <path d="M52 24 C42 20, 36 28, 34 35 L48 39 C53 36, 55 28, 52 24 Z" fill="#f9a8d4" stroke="#1e293b" stroke-width="2.3"/>
      <polygon points="32,14 36,26 48,27 38,34 42,46 32,39 22,46 26,34 16,27 28,26" fill="#fde047" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
    `),

    // --- RUBBLE (5) ---
    'rubble-autoEat': svgWrap('#fef08a', '#ca8a04', `
      <path d="M15 24 L37 24 L47 42 L20 45 Z" fill="#facc15" stroke="#1e293b" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="48" cy="39" r="5" fill="#334155" stroke="#1e293b" stroke-width="2"/>
      <circle cx="28" cy="34" r="5" fill="#fbbf24" stroke="#1e293b" stroke-width="2"/>
      <circle cx="35" cy="36" r="4" fill="#f59e0b" stroke="#1e293b" stroke-width="2"/>
    `),
    'rubble-fasterEat': svgWrap('#fef9c3', '#eab308', `
      <rect x="14" y="29" width="24" height="14" rx="3" fill="#facc15" stroke="#1e293b" stroke-width="2.4"/>
      <path d="M38 25 L50 32 L50 44 L38 43 Z" fill="#94a3b8" stroke="#1e293b" stroke-width="2.3"/>
      <circle cx="21" cy="45" r="5" fill="#1e293b"/>
      <circle cx="33" cy="45" r="5" fill="#1e293b"/>
      <polygon points="24,14 29,22 21,22" fill="#ef4444" stroke="#1e293b" stroke-width="1.8"/>
    `),
    'rubble-multiBite': svgWrap('#fde047', '#a16207', `
      <path d="M16 44 C16 24, 48 24, 48 44 Z" fill="#facc15" stroke="#1e293b" stroke-width="2.5"/>
      <rect x="13" y="42" width="38" height="6" rx="3" fill="#eab308" stroke="#1e293b" stroke-width="2.3"/>
      <circle cx="32" cy="31" r="6" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
      <path d="M29 31 L35 31 M32 28 L32 34" stroke="#1e293b" stroke-width="2"/>
    `),
    'rubble-treatPower': svgWrap('#fef08a', '#b45309', `
      <polygon points="20,46 15,28 28,17 44,21 49,38 37,48" fill="#facc15" stroke="#1e293b" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="25,29 33,22 40,28 35,38 26,37" fill="#fef08a" stroke="#1e293b" stroke-width="1.8"/>
    `),
    'rubble-mighty': svgWrap('#fde047', '#854d0e', `
      <circle cx="32" cy="33" r="15" fill="#334155" stroke="#1e293b" stroke-width="2.6"/>
      <polygon points="32,19 36,28 45,29 38,35 40,44 32,39 24,44 26,35 19,29 28,28" fill="#facc15" stroke="#1e293b" stroke-width="1.9" stroke-linejoin="round"/>
      <line x1="12" y1="18" x2="18" y2="23" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
      <line x1="52" y1="18" x2="46" y2="23" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
    `),

    // --- ROCKY (5) ---
    'rocky-autoEat': svgWrap('#bbf7d0', '#16a34a', `
      <path d="M18 46 L18 28 L36 22 L45 30" fill="none" stroke="#64748b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="18" cy="46" r="6" fill="#22c55e" stroke="#1e293b" stroke-width="2.3"/>
      <path d="M41 25 L50 22 M43 32 L50 36" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
      <circle cx="48" cy="29" r="4" fill="#fbbf24" stroke="#1e293b" stroke-width="2"/>
    `),
    'rocky-fasterEat': svgWrap('#dcfce7', '#15803d', `
      <path d="M22 48 L40 26 C37 20, 42 13, 49 16 L44 22 L48 26 L53 21 C55 27, 48 33, 43 30 L26 51 C23 53, 20 50, 22 48 Z" fill="#cbd5e1" stroke="#1e293b" stroke-width="2.3" stroke-linejoin="round"/>
      <circle cx="20" cy="20" r="6" fill="#22c55e" stroke="#1e293b" stroke-width="2"/>
    `),
    'rocky-multiBite': svgWrap('#d9f99d', '#16a34a', `
      <circle cx="32" cy="33" r="14" fill="#4ade80" stroke="#1e293b" stroke-width="2.4"/>
      <polygon points="32,20 38,29 26,29" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
      <polygon points="21,40 27,31 31,41" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
      <polygon points="43,40 33,41 37,31" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
    `),
    'rocky-treatPower': svgWrap('#a7f3d0', '#059669', `
      <rect x="16" y="25" width="32" height="16" rx="8" fill="#6ee7b7" stroke="#1e293b" stroke-width="2.4"/>
      <path d="M22 25 C22 18, 42 18, 42 25" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
      <circle cx="32" cy="18" r="4" fill="#22c55e" stroke="#1e293b" stroke-width="1.8"/>
    `),
    'rocky-mighty': svgWrap('#bef264', '#15803d', `
      <polygon points="32,12 48,22 48,42 32,52 16,42 16,22" fill="#4ade80" stroke="#1e293b" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="35,19 25,33 32,33 29,46 41,30 33,30" fill="#fde047" stroke="#1e293b" stroke-width="2" stroke-linejoin="round"/>
    `),

    // --- ZUMA (5) ---
    'zuma-autoEat': svgWrap('#fed7aa', '#ea580c', `
      <ellipse cx="32" cy="41" rx="18" ry="8" fill="#1e293b"/>
      <path d="M18 37 L46 37 L42 27 L22 27 Z" fill="#f97316" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="32" cy="22" r="6" fill="#38bdf8" stroke="#1e293b" stroke-width="2"/>
    `),
    'zuma-fasterEat': svgWrap('#ffedd5', '#f97316', `
      <path d="M12 36 C19 26, 28 26, 33 34 C38 22, 49 22, 52 36 C46 44, 18 46, 12 36 Z" fill="#38bdf8" stroke="#1e293b" stroke-width="2.4"/>
      <path d="M22 33 C25 29, 29 30, 31 34" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="44" cy="20" r="3" fill="#ffffff"/>
    `),
    'zuma-multiBite': svgWrap('#bae6fd', '#f97316', `
      <path d="M14 42 C20 34, 28 34, 34 40 C40 34, 46 34, 50 42 L50 48 L14 48 Z" fill="#0284c7" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="24" cy="25" r="6" fill="#fb923c" stroke="#1e293b" stroke-width="2"/>
      <circle cx="39" cy="23" r="6" fill="#fbbf24" stroke="#1e293b" stroke-width="2"/>
    `),
    'zuma-treatPower': svgWrap('#e0f2fe', '#c2410c', `
      <circle cx="32" cy="34" r="14" fill="#38bdf8" stroke="#1e293b" stroke-width="2.4"/>
      <path d="M22 32 C26 24, 38 24, 42 32 C38 42, 26 42, 22 32 Z" fill="#f97316" stroke="#1e293b" stroke-width="2"/>
      <circle cx="32" cy="17" r="4" fill="#fde047" stroke="#1e293b" stroke-width="1.8"/>
    `),
    'zuma-mighty': svgWrap('#38bdf8', '#ea580c', `
      <path d="M13 38 C20 26, 29 25, 34 34 C39 20, 49 20, 52 38 C46 47, 19 48, 13 38 Z" fill="#0ea5e9" stroke="#1e293b" stroke-width="2.5"/>
      <polygon points="32,12 35,20 44,21 37,26 39,34 32,29 25,34 27,26 20,21 29,20" fill="#fde047" stroke="#1e293b" stroke-width="1.8" stroke-linejoin="round"/>
    `),

    // --- 16 FACTORY UPGRADES ---
    'warm-ovens': svgWrap('#fed7aa', '#ea580c', `
      <rect x="15" y="20" width="34" height="30" rx="5" fill="#ef4444" stroke="#1e293b" stroke-width="2.5"/>
      <path d="M23 44 L23 33 C23 26, 41 26, 41 33 L41 44 Z" fill="#fb923c" stroke="#1e293b" stroke-width="2.2"/>
      <path d="M28 42 C28 35, 36 35, 36 42 Z" fill="#fde047"/>
      <path d="M24 14 L26 18 M32 12 L32 18 M40 14 L38 18" stroke="#fde047" stroke-width="2.5" stroke-linecap="round"/>
    `),
    'butter-mixer': svgWrap('#fef9c3', '#ca8a04', `
      <path d="M16 32 L48 32 L43 47 C41 50, 23 50, 21 47 Z" fill="#60a5fa" stroke="#1e293b" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="29" y="13" width="6" height="17" rx="2" fill="#f59e0b" stroke="#1e293b" stroke-width="2"/>
      <ellipse cx="32" cy="30" rx="13" ry="4" fill="#fef08a" stroke="#1e293b" stroke-width="2"/>
    `),
    'red-treat-hopper': svgWrap('#fecdd3', '#e11d48', `
      <path d="M20 28 C20 20, 44 20, 44 28 C44 41, 36 49, 32 50 C28 49, 20 41, 20 28 Z" fill="#ef4444" stroke="#1e293b" stroke-width="2.5"/>
      <path d="M23 22 L32 16 L41 22 L36 25 L32 21 L28 25 Z" fill="#22c55e" stroke="#1e293b" stroke-width="2"/>
      <circle cx="28" cy="32" r="2" fill="#fef08a"/>
      <circle cx="36" cy="35" r="2" fill="#fef08a"/>
      <circle cx="31" cy="41" r="2" fill="#fef08a"/>
    `),
    'lookout-slide': svgWrap('#f3e8ff', '#7e22ce', `
      <path d="M16 44 A16 16 0 0 1 48 44" fill="none" stroke="#9333ea" stroke-width="6" stroke-linecap="round"/>
      <path d="M22 44 C26 30, 38 30, 48 46" fill="none" stroke="#facc15" stroke-width="4" stroke-linecap="round"/>
      <circle cx="48" cy="46" r="4" fill="#fbbf24" stroke="#1e293b" stroke-width="2"/>
    `),
    'peanut-glaze': svgWrap('#fde68a', '#b45309', `
      <ellipse cx="28" cy="27" rx="8" ry="10" transform="rotate(-25 28 27)" fill="#d97706" stroke="#1e293b" stroke-width="2.3"/>
      <ellipse cx="36" cy="38" rx="9" ry="11" transform="rotate(-25 36 38)" fill="#f59e0b" stroke="#1e293b" stroke-width="2.3"/>
      <line x1="25" y1="22" x2="38" y2="42" stroke="#92400e" stroke-width="2" stroke-dasharray="3 3"/>
    `),
    'berry-dipper': svgWrap('#ffe4e6', '#be123c', `
      <circle cx="24" cy="40" r="9" fill="#e11d48" stroke="#1e293b" stroke-width="2.3"/>
      <circle cx="40" cy="41" r="9" fill="#ef4444" stroke="#1e293b" stroke-width="2.3"/>
      <path d="M24 31 C25 20, 32 16, 34 15 C36 20, 39 27, 40 32" fill="none" stroke="#15803d" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="38" cy="17" rx="6" ry="3" transform="rotate(-20 38 17)" fill="#4ade80" stroke="#1e293b" stroke-width="1.8"/>
    `),
    'turbo-rollers': svgWrap('#bae6fd', '#1d4ed8', `
      <rect x="12" y="34" width="40" height="12" rx="6" fill="#334155" stroke="#1e293b" stroke-width="2.4"/>
      <circle cx="19" cy="40" r="4" fill="#fde047"/>
      <circle cx="32" cy="40" r="4" fill="#fde047"/>
      <circle cx="45" cy="40" r="4" fill="#fde047"/>
      <polygon points="34,12 22,26 31,26 28,36 42,21 33,21" fill="#fde047" stroke="#1e293b" stroke-width="2"/>
    `),
    'jumbo-cutters': svgWrap('#e0e7ff', '#4338ca', `
      <circle cx="32" cy="36" r="10" fill="#a855f7" stroke="#1e293b" stroke-width="2.4"/>
      <circle cx="20" cy="24" r="5" fill="#c084fc" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="32" cy="19" r="5" fill="#c084fc" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="44" cy="24" r="5" fill="#c084fc" stroke="#1e293b" stroke-width="2.2"/>
    `),
    'golden-vault': svgWrap('#fef08a', '#a16207', `
      <rect x="15" y="26" width="34" height="22" rx="4" fill="#facc15" stroke="#1e293b" stroke-width="2.5"/>
      <path d="M15 26 C15 16, 49 16, 49 26 Z" fill="#eab308" stroke="#1e293b" stroke-width="2.5"/>
      <rect x="28" y="28" width="8" height="10" rx="2" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
      <circle cx="32" cy="33" r="2" fill="#1e293b"/>
    `),
    'twin-ovens': svgWrap('#ffedd5', '#dc2626', `
      <rect x="13" y="26" width="17" height="22" rx="3" fill="#ef4444" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="34" y="26" width="17" height="22" rx="3" fill="#ef4444" stroke="#1e293b" stroke-width="2.3"/>
      <polygon points="12,26 21.5,14 31,26" fill="#facc15" stroke="#1e293b" stroke-width="2.2"/>
      <polygon points="33,26 42.5,14 52,26" fill="#facc15" stroke="#1e293b" stroke-width="2.2"/>
    `),
    'super-red-syrup': svgWrap('#fecaca', '#991b1b', `
      <rect x="24" y="24" width="16" height="24" rx="5" fill="#ef4444" stroke="#1e293b" stroke-width="2.4"/>
      <rect x="28" y="15" width="8" height="9" rx="2" fill="#fca5a5" stroke="#1e293b" stroke-width="2"/>
      <path d="M28 36 C28 32, 36 32, 36 36 C36 40, 32 43, 32 43 C32 43, 28 40, 28 36 Z" fill="#fef08a"/>
    `),
    'triple-frosting': svgWrap('#fce7f3', '#db2777', `
      <rect x="15" y="39" width="34" height="10" rx="4" fill="#f472b6" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="19" y="29" width="26" height="10" rx="4" fill="#fde047" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="23" y="20" width="18" height="9" rx="4" fill="#38bdf8" stroke="#1e293b" stroke-width="2.3"/>
      <circle cx="32" cy="15" r="4" fill="#ef4444" stroke="#1e293b" stroke-width="2"/>
    `),
    'royal-gold-press': svgWrap('#fef9c3', '#ca8a04', `
      <polygon points="15,44 19,22 28,32 32,17 36,32 45,22 49,44" fill="#facc15" stroke="#1e293b" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="32" cy="37" r="4" fill="#ef4444" stroke="#1e293b" stroke-width="1.8"/>
      <circle cx="22" cy="38" r="3" fill="#38bdf8" stroke="#1e293b" stroke-width="1.5"/>
      <circle cx="42" cy="38" r="3" fill="#38bdf8" stroke="#1e293b" stroke-width="1.5"/>
    `),
    'rocket-belts': svgWrap('#c7d2fe', '#4f46e5', `
      <path d="M32 12 C42 22, 43 37, 36 45 L28 45 C21 37, 22 22, 32 12 Z" fill="#f8fafc" stroke="#1e293b" stroke-width="2.4"/>
      <circle cx="32" cy="27" r="4.5" fill="#38bdf8" stroke="#1e293b" stroke-width="2"/>
      <polygon points="24,38 17,46 25,44" fill="#ef4444" stroke="#1e293b" stroke-width="2"/>
      <polygon points="40,38 47,46 39,44" fill="#ef4444" stroke="#1e293b" stroke-width="2"/>
      <polygon points="28,45 32,54 36,45" fill="#f97316"/>
    `),
    'rainbow-foundry': svgWrap('#e9d5ff', '#7e22ce', `
      <path d="M14 42 A18 18 0 0 1 50 42" fill="none" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/>
      <path d="M19 42 A13 13 0 0 1 45 42" fill="none" stroke="#facc15" stroke-width="5" stroke-linecap="round"/>
      <path d="M24 42 A8 8 0 0 1 40 42" fill="none" stroke="#38bdf8" stroke-width="5" stroke-linecap="round"/>
      <circle cx="15" cy="44" r="5" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
      <circle cx="49" cy="44" r="5" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
    `),
    'lookout-bakery': svgWrap('#bae6fd', '#0369a1', `
      <rect x="25" y="23" width="14" height="27" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.3"/>
      <path d="M16 24 L48 24 L44 15 L20 15 Z" fill="#ef4444" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="19" y="24" width="26" height="7" rx="2" fill="#38bdf8" stroke="#1e293b" stroke-width="2"/>
      <circle cx="32" cy="40" r="4" fill="#facc15" stroke="#1e293b" stroke-width="2"/>
    `),

    // --- 9 HELP WANTED CHARACTERS ---
    'helper-robo_dog': svgWrap('#e2e8f0', '#475569', `
      <rect x="20" y="22" width="24" height="22" rx="6" fill="#cbd5e1" stroke="#1e293b" stroke-width="2.5"/>
      <line x1="32" y1="12" x2="32" y2="22" stroke="#1e293b" stroke-width="2.5"/>
      <circle cx="32" cy="12" r="3.5" fill="#22c55e" stroke="#1e293b" stroke-width="2"/>
      <circle cx="26" cy="31" r="3" fill="#38bdf8"/>
      <circle cx="38" cy="31" r="3" fill="#38bdf8"/>
      <rect x="26" y="38" width="12" height="3" rx="1.5" fill="#1e293b"/>
    `),
    'helper-cali': svgWrap('#f3e8ff', '#9333ea', `
      <polygon points="18,28 21,15 29,24" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.2"/>
      <polygon points="46,28 43,15 35,24" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="32" cy="34" r="14" fill="#f8fafc" stroke="#1e293b" stroke-width="2.5"/>
      <circle cx="27" cy="33" r="2.5" fill="#22c55e"/>
      <circle cx="37" cy="33" r="2.5" fill="#22c55e"/>
      <polygon points="30,38 34,38 32,41" fill="#ec4899"/>
    `),
    'helper-monkey': svgWrap('#fef3c7', '#b45309', `
      <circle cx="17" cy="32" r="6" fill="#d97706" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="47" cy="32" r="6" fill="#d97706" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="32" cy="33" r="13" fill="#92400e" stroke="#1e293b" stroke-width="2.5"/>
      <ellipse cx="32" cy="38" rx="9" ry="7" fill="#fde68a"/>
      <circle cx="27" cy="30" r="2.2" fill="#1e293b"/>
      <circle cx="37" cy="30" r="2.2" fill="#1e293b"/>
    `),
    'helper-captain_turbot': svgWrap('#bae6fd', '#0369a1', `
      <path d="M18 28 L46 28 L42 19 L22 19 Z" fill="#facc15" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="16" y="28" width="32" height="5" rx="2" fill="#eab308" stroke="#1e293b" stroke-width="2"/>
      <circle cx="32" cy="40" r="9" fill="#fed7aa" stroke="#1e293b" stroke-width="2.2"/>
      <rect x="23" y="36" width="8" height="5" rx="1.5" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
      <rect x="33" y="36" width="8" height="5" rx="1.5" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
    `),
    'helper-katie': svgWrap('#fce7f3', '#db2777', `
      <circle cx="32" cy="35" r="12" fill="#fed7aa" stroke="#1e293b" stroke-width="2.3"/>
      <path d="M18 32 C18 18, 46 18, 46 32" fill="#facc15" stroke="#1e293b" stroke-width="2.3"/>
      <circle cx="44" cy="21" r="6" fill="#ec4899" stroke="#1e293b" stroke-width="2"/>
      <circle cx="28" cy="35" r="2" fill="#1e293b"/>
      <circle cx="36" cy="35" r="2" fill="#1e293b"/>
    `),
    'helper-carlos': svgWrap('#dcfce7', '#15803d', `
      <circle cx="32" cy="35" r="13" fill="#e5a97c" stroke="#1e293b" stroke-width="2.3"/>
      <path d="M20 26 C22 16, 42 16, 44 26 Z" fill="#16a34a" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="20" y="25" width="24" height="4" rx="2" fill="#fde047" stroke="#1e293b" stroke-width="2"/>
      <circle cx="27" cy="35" r="2" fill="#1e293b"/>
      <circle cx="37" cy="35" r="2" fill="#1e293b"/>
    `),
    'helper-princess': svgWrap('#fbcfe8', '#be185d', `
      <polygon points="18,32 22,17 28,26 32,14 36,26 42,17 46,32" fill="#facc15" stroke="#1e293b" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="32" cy="40" r="11" fill="#fed7aa" stroke="#1e293b" stroke-width="2.3"/>
      <circle cx="32" cy="25" r="2.5" fill="#ec4899"/>
      <circle cx="28" cy="40" r="2" fill="#1e293b"/>
      <circle cx="36" cy="40" r="2" fill="#1e293b"/>
    `),
    'helper-humdinger': svgWrap('#e9d5ff', '#581c87', `
      <rect x="22" y="12" width="20" height="17" rx="2" fill="#7e22ce" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="16" y="28" width="32" height="5" rx="2.5" fill="#581c87" stroke="#1e293b" stroke-width="2.2"/>
      <circle cx="32" cy="41" r="10" fill="#fed7aa" stroke="#1e293b" stroke-width="2.2"/>
      <path d="M22 44 C26 40, 38 40, 42 44" fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
    `),
    'helper-ryder': svgWrap('#fee2e2', '#dc2626', `
      <polygon points="20,27 25,13 31,21 37,12 43,23 46,27" fill="#78350f" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="32" cy="35" r="12" fill="#fed7aa" stroke="#1e293b" stroke-width="2.3"/>
      <rect x="22" y="44" width="20" height="8" rx="3" fill="#ef4444" stroke="#1e293b" stroke-width="2"/>
      <circle cx="28" cy="34" r="2" fill="#1e293b"/>
      <circle cx="36" cy="34" r="2" fill="#1e293b"/>
    `),
  };

  function getUpgradeIconSvg(id) {
    return (
      ICONS[id] ||
      svgWrap('#e2e8f0', '#94a3b8', `<circle cx="32" cy="32" r="10" fill="#fbbf24" stroke="#1e293b" stroke-width="2.5"/>`)
    );
  }

  root.PupFactoryIcons = {
    ICONS,
    getUpgradeIconSvg,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
