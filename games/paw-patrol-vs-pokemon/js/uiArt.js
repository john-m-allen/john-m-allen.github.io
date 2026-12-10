// Hand-drawn children's-drawing style inline SVG art (zero emojis) for Paw Patrol vs Pokémon UI
(function (root) {
  const INK = '#1e1b18';

  function wrapSvg(viewBox, className, inner, extraAttr = '') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" class="art-svg ${className}" aria-hidden="true" focusable="false" ${extraAttr}>${inner}</svg>`;
  }

  // Class icons (chunky crayon/marker aesthetic with bold #1e1b18 ink outlines)
  function getClassIconSvg(combatClass, sizeClass = 'art-icon-sm') {
    if (combatClass === 'warrior') {
      // Red shield + golden star badge
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <path d="M14 2.5 L24 6.2 V13.6 C24 19.8 19.6 23.9 14 25.8 C8.4 23.9 4 19.8 4 13.6 V6.2 Z"
          fill="#ef4444" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M14 5.8 L20.5 8.2 V13.3 C20.5 17.5 17.6 20.5 14 22 C10.4 20.5 7.5 17.5 7.5 13.3 V8.2 Z"
          fill="#fca5a5" opacity="0.4"/>
        <path d="M9.5 18.5 L18.8 9.2 M16.4 8.6 L19.6 8.6 L19.6 11.8"
          fill="none" stroke="#fef08a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M9.2 15.6 L12.4 18.8" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
        `
      );
    }
    if (combatClass === 'ranger') {
      // Emerald green curved bow & feathered arrow
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <path d="M7.5 21.5 C3.5 16.5 4.2 9.2 10.5 5.2 C13.5 3.4 16.5 3.4 19.5 4.8"
          fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M7.5 21.5 C3.5 16.5 4.2 9.2 10.5 5.2 C13.5 3.4 16.5 3.4 19.5 4.8"
          fill="none" stroke="#22c55e" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="7.5" y1="21.5" x2="19.5" y2="4.8" stroke="#fde68a" stroke-width="1.6" stroke-linecap="round"/>
        <line x1="8.5" y1="19.5" x2="23.2" y2="6.2" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M18.2 5.4 L24.2 5.2 L23.5 11.2 Z" fill="#facc15" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
        `
      );
    }
    // mage: purple magic star wand + sparkles
    return wrapSvg(
      '0 0 28 28',
      sizeClass,
      `
      <line x1="5.2" y1="22.8" x2="15.8" y2="12.2" stroke="${INK}" stroke-width="4.6" stroke-linecap="round"/>
      <line x1="5.2" y1="22.8" x2="15.8" y2="12.2" stroke="#a855f7" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M17.5 3.2 L19.6 7.8 L24.6 8.3 L20.8 11.7 L21.9 16.7 L17.5 14 L13.1 16.7 L14.2 11.7 L10.4 8.3 L15.4 7.8 Z"
        fill="#fde047" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
      <circle cx="7.5" cy="7.5" r="1.7" fill="#c084fc" stroke="${INK}" stroke-width="1.3"/>
      <circle cx="22.8" cy="20.4" r="1.5" fill="#7dd3fc" stroke="${INK}" stroke-width="1.2"/>
      `
    );
  }

  function getIconSvg(name, sizeClass = 'art-icon-sm') {
    if (name === 'warrior' || name === 'ranger' || name === 'mage') {
      return getClassIconSvg(name, sizeClass);
    }
    if (name === 'coin') {
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <circle cx="14" cy="14" r="10.8" fill="#facc15" stroke="${INK}" stroke-width="2.5"/>
        <circle cx="14" cy="14" r="7.4" fill="#fde047" stroke="#ca8a04" stroke-width="1.6"/>
        <circle cx="14" cy="15.4" r="2.6" fill="#ca8a04"/>
        <circle cx="10.5" cy="11.2" r="1.3" fill="#ca8a04"/>
        <circle cx="14" cy="9.8" r="1.3" fill="#ca8a04"/>
        <circle cx="17.5" cy="11.2" r="1.3" fill="#ca8a04"/>
        `
      );
    }
    if (name === 'soundOn') {
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <path d="M4.5 11.2 H9.5 L17 5.5 V22.5 L9.5 16.8 H4.5 Z" fill="#38bdf8" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
        <path d="M20.2 10.2 C22.2 12.2 22.2 15.8 20.2 17.8" fill="none" stroke="${INK}" stroke-width="2.3" stroke-linecap="round"/>
        <path d="M22.8 7.5 C26 11 26 17 22.8 20.5" fill="none" stroke="#0284c7" stroke-width="2.3" stroke-linecap="round"/>
        `
      );
    }
    if (name === 'soundOff') {
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <path d="M4.5 11.2 H9.5 L17 5.5 V22.5 L9.5 16.8 H4.5 Z" fill="#cbd5e1" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
        <path d="M20 10.5 L25 17.5 M25 10.5 L20 17.5" fill="none" stroke="#ef4444" stroke-width="2.8" stroke-linecap="round"/>
        `
      );
    }
    if (name === 'install') {
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <rect x="6.5" y="3" width="15" height="22" rx="3.5" fill="#bae6fd" stroke="${INK}" stroke-width="2.4"/>
        <path d="M14 8 V16.5 M10.2 13.5 L14 17.5 L17.8 13.5" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="14" cy="21.5" r="1.2" fill="${INK}"/>
        `
      );
    }
    if (name === 'battle') {
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <path d="M5.5 22.5 L20.5 5.5 L23 5 L22.5 7.5 L7.5 22.5 Z" fill="#fde047" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="M22.5 22.5 L7.5 5.5 L5 5 L5.5 7.5 L20.5 22.5 Z" fill="#fca5a5" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="M5 17.5 L10.5 23 M23 17.5 L17.5 23" stroke="${INK}" stroke-width="2.3" stroke-linecap="round"/>
        `
      );
    }
    if (name === 'play') {
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <path d="M7.5 5.2 L22.8 14 L7.5 22.8 Z" fill="#fef08a" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
        `
      );
    }
    if (name === 'replay') {
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <path d="M21.5 14 A7.5 7.5 0 1 1 18.8 8.2" fill="none" stroke="#fef08a" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M21.5 14 A7.5 7.5 0 1 1 18.8 8.2" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M19.8 4.2 L22.5 9.8 L16.2 9.8 Z" fill="#fef08a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
        `
      );
    }
    if (name === 'flame') {
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <path d="M14.5 2.5 C17.5 7 22.5 9.8 22.5 16 C22.5 21.2 18.6 25 14 25 C9.4 25 5.5 21.4 5.5 16.4 C5.5 12.2 8.2 9.4 10 7.6 C10.3 10 11.4 11 12.2 11.2 C11.4 7.6 12.6 4.8 14.5 2.5 Z"
          fill="#f97316" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M14.2 12.5 C16.2 14.8 17.5 16.8 17.5 19.2 C17.5 21.3 15.9 22.8 14 22.8 C12.1 22.8 10.5 21.3 10.5 19.2 C10.5 16.6 12.2 14.5 14.2 12.5 Z"
          fill="#fde047"/>
        `
      );
    }
    if (name === 'crest') {
      // Hand-drawn Paw Patrol Victory / Shield Crest (zero crown emoji!)
      return wrapSvg(
        '0 0 48 48',
        sizeClass,
        `
        <path d="M24 4 L41 9.5 V23 C41 33.4 33.8 40.5 24 44 C14.2 40.5 7 33.4 7 23 V9.5 Z"
          fill="#ef4444" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M24 9 L36 12.8 V22.5 C36 30.2 30.8 35.6 24 38.4 C17.2 35.6 12 30.2 12 22.5 V12.8 Z"
          fill="#38bdf8" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <ellipse cx="24" cy="27.5" rx="5.2" ry="4.4" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="17.5" cy="21" r="2.2" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="21.8" cy="18.2" r="2.2" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="26.2" cy="18.2" r="2.2" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="30.5" cy="21" r="2.2" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>
        `
      );
    }
    if (name === 'close') {
      return wrapSvg(
        '0 0 24 24',
        sizeClass,
        `<path d="M6 6 L18 18 M18 6 L6 18" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`
      );
    }
    if (name === 'paw') {
      return wrapSvg(
        '0 0 28 28',
        sizeClass,
        `
        <ellipse cx="14" cy="18.2" rx="5.2" ry="4.4" fill="#fef08a" stroke="${INK}" stroke-width="2.1"/>
        <circle cx="7.4" cy="12" r="2.3" fill="#fef08a" stroke="${INK}" stroke-width="1.9"/>
        <circle cx="11.8" cy="8.5" r="2.3" fill="#fef08a" stroke="${INK}" stroke-width="1.9"/>
        <circle cx="16.4" cy="8.5" r="2.3" fill="#fef08a" stroke="${INK}" stroke-width="1.9"/>
        <circle cx="20.6" cy="12" r="2.3" fill="#fef08a" stroke="${INK}" stroke-width="1.9"/>
        `
      );
    }
    return '';
  }

  // Simplified Visual Combat Triangle Diagram:
  // Warrior (Top) -> Ranger (Bottom-Right) -> Mage (Bottom-Left) -> Warrior (Top)
  function renderCombatTriangleSvg(opts = {}) {
    const compact = Boolean(opts.compact);
    const uid = compact ? 'hud-tri' : 'title-tri';
    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 144" class="combat-tri-svg ${compact ? 'is-compact' : 'is-large'}" role="img" aria-label="Combat Triangle: Warrior beats Ranger, Ranger beats Mage, Mage beats Warrior">
        <defs>
          <marker id="${uid}-arrow-w" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.2" markerHeight="6.2" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#ef4444" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
          </marker>
          <marker id="${uid}-arrow-r" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.2" markerHeight="6.2" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#16a34a" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
          </marker>
          <marker id="${uid}-arrow-m" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.2" markerHeight="6.2" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#7c3aed" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
          </marker>
        </defs>

        <!-- Hand-drawn dashed triangle guide -->
        <polygon points="90,32 144,108 36,108" fill="#fffbeb" fill-opacity="0.72" stroke="${INK}" stroke-width="2" stroke-dasharray="4 4" stroke-linejoin="round"/>

        <!-- Arrow 1: Warrior (Top) -> Ranger (Bottom-Right) -->
        <path d="M 111 38 Q 139 58 143 84" fill="none" stroke="${INK}" stroke-width="5.2" stroke-linecap="round"/>
        <path d="M 111 38 Q 139 58 143 84" fill="none" stroke="#ef4444" stroke-width="3" stroke-linecap="round" marker-end="url(#${uid}-arrow-w)"/>

        <!-- Arrow 2: Ranger (Bottom-Right) -> Mage (Bottom-Left) -->
        <path d="M 122 114 Q 90 124 62 114" fill="none" stroke="${INK}" stroke-width="5.2" stroke-linecap="round"/>
        <path d="M 122 114 Q 90 124 62 114" fill="none" stroke="#16a34a" stroke-width="3" stroke-linecap="round" marker-end="url(#${uid}-arrow-r)"/>

        <!-- Arrow 3: Mage (Bottom-Left) -> Warrior (Top) -->
        <path d="M 37 84 Q 41 58 68 38" fill="none" stroke="${INK}" stroke-width="5.2" stroke-linecap="round"/>
        <path d="M 37 84 Q 41 58 68 38" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linecap="round" marker-end="url(#${uid}-arrow-m)"/>

        <!-- Vertex 1: Top WARRIOR -->
        <g transform="translate(90, 27)">
          <circle cx="0" cy="0" r="22" fill="#fee2e2" stroke="${INK}" stroke-width="3"/>
          <g transform="translate(-13, -15) scale(0.92)">
            <path d="M14 2.5 L24 6.2 V13.6 C24 19.8 19.6 23.9 14 25.8 C8.4 23.9 4 19.8 4 13.6 V6.2 Z" fill="#ef4444" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M9.5 18.5 L18.8 9.2 M16.4 8.6 L19.6 8.6 L19.6 11.8" fill="none" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
          <text x="0" y="34" text-anchor="middle" font-size="11" font-weight="900" fill="${INK}" stroke="#fffdf4" stroke-width="3" paint-order="stroke">Warrior</text>
        </g>

        <!-- Vertex 2: Bottom-Right RANGER -->
        <g transform="translate(144, 108)">
          <circle cx="0" cy="0" r="22" fill="#dcfce7" stroke="${INK}" stroke-width="3"/>
          <g transform="translate(-13, -14) scale(0.92)">
            <path d="M7.5 21.5 C3.5 16.5 4.2 9.2 10.5 5.2 C13.5 3.4 16.5 3.4 19.5 4.8" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
            <path d="M7.5 21.5 C3.5 16.5 4.2 9.2 10.5 5.2 C13.5 3.4 16.5 3.4 19.5 4.8" fill="none" stroke="#22c55e" stroke-width="2.2" stroke-linecap="round"/>
            <line x1="7.5" y1="21.5" x2="19.5" y2="4.8" stroke="#ca8a04" stroke-width="1.6"/>
            <line x1="8.5" y1="19.5" x2="22.8" y2="6.5" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
            <path d="M18.2 5.4 L24.2 5.2 L23.5 11.2 Z" fill="#facc15" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
          </g>
          <text x="0" y="32" text-anchor="middle" font-size="11" font-weight="900" fill="${INK}" stroke="#fffdf4" stroke-width="3" paint-order="stroke">Ranger</text>
        </g>

        <!-- Vertex 3: Bottom-Left MAGE -->
        <g transform="translate(36, 108)">
          <circle cx="0" cy="0" r="22" fill="#ede9fe" stroke="${INK}" stroke-width="3"/>
          <g transform="translate(-13, -14) scale(0.92)">
            <line x1="5.2" y1="22.8" x2="15.8" y2="12.2" stroke="${INK}" stroke-width="4.4" stroke-linecap="round"/>
            <line x1="5.2" y1="22.8" x2="15.8" y2="12.2" stroke="#a855f7" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M17.5 3.2 L19.6 7.8 L24.6 8.3 L20.8 11.7 L21.9 16.7 L17.5 14 L13.1 16.7 L14.2 11.7 L10.4 8.3 L15.4 7.8 Z" fill="#fde047" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
          </g>
          <text x="0" y="32" text-anchor="middle" font-size="11" font-weight="900" fill="${INK}" stroke="#fffdf4" stroke-width="3" paint-order="stroke">Mage</text>
        </g>
      </svg>
    `;
  }

  root.PawPokeArt = {
    getClassIconSvg,
    getIconSvg,
    renderCombatTriangleSvg,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
