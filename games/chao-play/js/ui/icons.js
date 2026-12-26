/* Chao Play — Custom Symmetric Inline SVG Icon Library (ZERO Emojis!) */
(function (root) {
  'use strict';

  function wrap(inner, size, cls) {
    var s = size || 24;
    var c = cls ? ' class="' + cls + '"' : '';
    return '<svg viewBox="0 0 32 32" width="' + s + '" height="' + s + '"' + c + ' aria-hidden="true">' + inner + '</svg>';
  }

  function coin(size) {
    return wrap(
      '<circle cx="16" cy="16" r="13" fill="#ffd54f" stroke="#c77c02" stroke-width="2.4"/>' +
      '<circle cx="16" cy="16" r="8.5" fill="#ffecb3" stroke="#f59e0b" stroke-width="1.5"/>' +
      '<polygon points="16,9.5 18,14 22.8,14.4 19.2,17.4 20.3,22 16,19.4 11.7,22 12.8,17.4 9.2,14.4 14,14" fill="#f59e0b"/>',
      size
    );
  }

  function stat(statId, size) {
    if (statId === 'swim') {
      return wrap(
        '<circle cx="16" cy="16" r="14" fill="#e1f5fe" stroke="#0288d1" stroke-width="2"/>' +
        '<path d="M16 7C16 7 8.5 15.2 8.5 19.5A7.5 7.5 0 0023.5 19.5C23.5 15.2 16 7 16 7z" fill="#29b6f6" stroke="#01579b" stroke-width="1.6"/>' +
        '<ellipse cx="13.5" cy="18.5" rx="1.6" ry="3" fill="#b3e5fc"/>',
        size
      );
    }
    if (statId === 'fly') {
      return wrap(
        '<circle cx="16" cy="16" r="14" fill="#f3e5f5" stroke="#8e24aa" stroke-width="2"/>' +
        '<path d="M7 20C9 11 17 8 25 10C22 15 19 20 12 22L8 23Z" fill="#ab47bc" stroke="#4a148c" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M11 18C14 15 18 13 22 12" fill="none" stroke="#f3e5f5" stroke-width="1.8" stroke-linecap="round"/>',
        size
      );
    }
    if (statId === 'run') {
      return wrap(
        '<circle cx="16" cy="16" r="14" fill="#e8f5e9" stroke="#2e7d32" stroke-width="2"/>' +
        '<polygon points="18,5 8,17 15,17 13,27 24,14 17,14" fill="#66bb6a" stroke="#1b5e20" stroke-width="1.5" stroke-linejoin="round"/>',
        size
      );
    }
    if (statId === 'stamina') {
      return wrap(
        '<circle cx="16" cy="16" r="14" fill="#fffde7" stroke="#f57f17" stroke-width="2"/>' +
        '<path d="M16 25C16 25 7.5 19 7.5 12.8A4.8 4.8 0 0116 10.6A4.8 4.8 0 0124.5 12.8C24.5 19 16 25 16 25Z" fill="#fbc02d" stroke="#c77c02" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<ellipse cx="12.5" cy="12.5" rx="1.5" ry="2.2" fill="#fff9c4"/>',
        size
      );
    }
    // power
    return wrap(
      '<circle cx="16" cy="16" r="14" fill="#fbe9e7" stroke="#d84315" stroke-width="2"/>' +
      '<polygon points="16,6 19.2,12.2 26,13.2 21,18 22.2,24.8 16,21.5 9.8,24.8 11,18 6,13.2 12.8,12.2" fill="#ff7043" stroke="#bf360c" stroke-width="1.4" stroke-linejoin="round"/>',
      size
    );
  }

  function fruit(fruitId, size) {
    if (fruitId === 'garden_fruit') {
      return wrap(
        '<path d="M16 9C16 6 19 5 21 6" fill="none" stroke="#6d4c41" stroke-width="2.4" stroke-linecap="round"/>' +
        '<ellipse cx="20" cy="8" rx="4" ry="2.2" transform="rotate(-25 20 8)" fill="#4caf50"/>' +
        '<circle cx="16" cy="18" r="9.5" fill="#66bb6a" stroke="#2e7d32" stroke-width="2"/>' +
        '<ellipse cx="12.5" cy="15" rx="2" ry="3.2" fill="#c8e6c9"/>',
        size
      );
    }
    if (fruitId === 'star_fruit') {
      return wrap(
        '<polygon points="16,3.5 19.8,11.5 28.5,12.6 22,18.6 23.7,27.2 16,23 8.3,27.2 10,18.6 3.5,12.6 12.2,11.5" fill="#ffca28" stroke="#c77c02" stroke-width="2" stroke-linejoin="round"/>' +
        '<circle cx="16" cy="16" r="3" fill="#fff8e1"/>',
        size
      );
    }
    if (fruitId === 'peach') {
      return wrap(
        '<path d="M16 9C16 6.2 18.6 4.8 20.8 5.6" fill="none" stroke="#6d4c41" stroke-width="2.2" stroke-linecap="round"/>' +
        '<ellipse cx="20.2" cy="7.8" rx="4" ry="2.1" transform="rotate(-24 20.2 7.8)" fill="#66bb6a" stroke="#2e7d32" stroke-width="1.2"/>' +
        '<path d="M16 9.5C13.6 7.8 8.2 9.4 7.4 15.2C6.8 20.8 11.4 26.2 16 27C20.6 26.2 25.2 20.8 24.6 15.2C23.8 9.4 18.4 7.8 16 9.5Z" fill="#ff8a65" stroke="#bf360c" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M16 9.8C15.1 12.2 15.2 14.8 16 17" fill="none" stroke="#d84315" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>' +
        '<ellipse cx="11.6" cy="15.8" rx="3" ry="4.4" transform="rotate(-14 11.6 15.8)" fill="#ffccbc" opacity="0.72"/>' +
        '<circle cx="20.2" cy="18.2" r="3.4" fill="#f48fb1" opacity="0.48"/>',
        size
      );
    }
    if (fruitId === 'heart_fruit') {
      return wrap(
        '<path d="M16 9.2C16 6.2 18.2 4.4 20.4 5" fill="none" stroke="#5d4037" stroke-width="2.2" stroke-linecap="round"/>' +
        '<ellipse cx="19.6" cy="6.8" rx="3.8" ry="1.9" transform="rotate(-28 19.6 6.8)" fill="#66bb6a" stroke="#2e7d32" stroke-width="1.2"/>' +
        '<path d="M16 26.8C16 26.8 5.2 19.8 5.2 12.6A5.6 5.6 0 0116 9.8A5.6 5.6 0 0126.8 12.6C26.8 19.8 16 26.8 16 26.8Z" fill="#ec407a" stroke="#880e4f" stroke-width="2" stroke-linejoin="round"/>' +
        '<ellipse cx="11.2" cy="12.6" rx="2.1" ry="2.8" transform="rotate(-24 11.2 12.6)" fill="#fce4ec" opacity="0.82"/>',
        size
      );
    }
    // berry
    return wrap(
      '<ellipse cx="16" cy="7.5" rx="4.5" ry="2.2" fill="#66bb6a" stroke="#2e7d32" stroke-width="1.4"/>' +
      '<circle cx="16" cy="18.5" r="9" fill="#ec407a" stroke="#880e4f" stroke-width="2"/>' +
      '<circle cx="13" cy="16" r="1.4" fill="#fce4ec"/><circle cx="18.5" cy="17" r="1.2" fill="#f8bbd0"/><circle cx="15.5" cy="21" r="1.2" fill="#f8bbd0"/>',
      size
    );
  }

  var _rbEggSeq = 0;

  function egg(colorHex, spotHex, size, tieDyePattern) {
    var col = colorHex || '#4dd0e1';
    var sp = spotHex || '#00838f';
    if (colorHex === 'rainbow') {
      var cols = (tieDyePattern && Array.isArray(tieDyePattern.colors) && tieDyePattern.colors.length === 4)
        ? tieDyePattern.colors
        : ['#ff5ea8', '#ffe047', '#3de8b0', '#448aff'];
      _rbEggSeq += 1;
      var uid = 'rbEgg_' + (tieDyePattern && tieDyePattern.patternSeed ? tieDyePattern.patternSeed : 'def') + '_' + _rbEggSeq;
      return wrap(
        '<defs>' +
        '<radialGradient id="' + uid + '_0" cx="25%" cy="28%" r="52%"><stop offset="0%" stop-color="' + cols[0] + '"/><stop offset="100%" stop-color="' + cols[0] + '" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="' + uid + '_1" cx="76%" cy="30%" r="52%"><stop offset="0%" stop-color="' + cols[1] + '"/><stop offset="100%" stop-color="' + cols[1] + '" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="' + uid + '_2" cx="28%" cy="76%" r="52%"><stop offset="0%" stop-color="' + cols[2] + '"/><stop offset="100%" stop-color="' + cols[2] + '" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="' + uid + '_3" cx="74%" cy="76%" r="52%"><stop offset="0%" stop-color="' + cols[3] + '"/><stop offset="100%" stop-color="' + cols[3] + '" stop-opacity="0"/></radialGradient>' +
        '<clipPath id="' + uid + '_clip"><path d="M16 4C9.5 4 6 13 6 19.5A10 10 0 0026 19.5C26 13 22.5 4 16 4Z"/></clipPath>' +
        '</defs>' +
        '<path d="M16 4C9.5 4 6 13 6 19.5A10 10 0 0026 19.5C26 13 22.5 4 16 4Z" fill="#ffffff" stroke="#263238" stroke-width="2.2"/>' +
        '<g clip-path="url(#' + uid + '_clip)">' +
        '<rect x="4" y="2" width="24" height="28" fill="url(#' + uid + '_0)"/>' +
        '<rect x="4" y="2" width="24" height="28" fill="url(#' + uid + '_1)"/>' +
        '<rect x="4" y="2" width="24" height="28" fill="url(#' + uid + '_2)"/>' +
        '<rect x="4" y="2" width="24" height="28" fill="url(#' + uid + '_3)"/>' +
        '</g>' +
        '<path d="M16 4C9.5 4 6 13 6 19.5A10 10 0 0026 19.5C26 13 22.5 4 16 4Z" fill="none" stroke="#263238" stroke-width="2.2"/>',
        size
      );
    }
    return wrap(
      '<path d="M16 4C9.5 4 6 13 6 19.5A10 10 0 0026 19.5C26 13 22.5 4 16 4Z" fill="' + col + '" stroke="#263238" stroke-width="2.2"/>' +
      '<circle cx="12" cy="17" r="2.6" fill="' + sp + '"/>' +
      '<circle cx="19.5" cy="21" r="2.3" fill="' + sp + '"/>' +
      '<circle cx="17" cy="11" r="1.9" fill="' + sp + '"/>',
      size
    );
  }

  function animal(animalId, size) {
    var map = {
      dolphin: { bg: '#4fc3f7', ac: '#e1f5fe', extra: '<path d="M16 4 C13 9 13 12 16 12 C19 12 19 9 16 4 Z" fill="#0288d1"/>' },
      otter: { bg: '#8d6e63', ac: '#efebe9', extra: '<circle cx="9" cy="11" r="3.6" fill="#6d4c41"/><circle cx="23" cy="11" r="3.6" fill="#6d4c41"/>' },
      frog: { bg: '#66bb6a', ac: '#dcedc8', extra: '<circle cx="11" cy="10" r="4" fill="#66bb6a" stroke="#2e7d32" stroke-width="1.4"/><circle cx="21" cy="10" r="4" fill="#66bb6a" stroke="#2e7d32" stroke-width="1.4"/>' },
      mermaid: { bg: '#26c6da', ac: '#f48fb1', extra: '<polygon points="10,10 16,4 22,10" fill="#ffd54f" stroke="#b8860b" stroke-width="1.3"/>' },
      mole: { bg: '#6d4c41', ac: '#f48fb1', extra: '<rect x="10" y="7" width="12" height="5" rx="2" fill="#ffca28"/><circle cx="16" cy="9" r="2.2" fill="#fff59d"/>' },
      beetle: { bg: '#3949ab', ac: '#ffca28', extra: '<rect x="14.5" y="4" width="3" height="9" rx="1" fill="#ffca28"/><rect x="11" y="4" width="10" height="3" rx="1.2" fill="#ffca28"/>' },
      gopher: { bg: '#a1887f', ac: '#fff8e1', extra: '<circle cx="9" cy="11" r="3.4" fill="#8d6e63"/><circle cx="23" cy="11" r="3.4" fill="#8d6e63"/><rect x="13" y="23" width="6" height="3.5" rx="1" fill="#ffffff"/>' },
      dragon: { bg: '#7e57c2', ac: '#ffd54f', extra: '<polygon points="9,12 12,4 15,12" fill="#ffd54f" stroke="#4a148c" stroke-width="1.4"/><polygon points="17,12 20,4 23,12" fill="#ffd54f" stroke="#4a148c" stroke-width="1.4"/>' },
      cheetah: { bg: '#ffb74d', ac: '#4e342e', extra: '<circle cx="10" cy="12" r="2.8" fill="#ffb74d" stroke="#4e342e" stroke-width="1.2"/><circle cx="22" cy="12" r="2.8" fill="#ffb74d" stroke="#4e342e" stroke-width="1.2"/><circle cx="11" cy="15" r="1.4" fill="#4e342e"/><circle cx="21" cy="15" r="1.4" fill="#4e342e"/>' },
      pony: { bg: '#f48fb1', ac: '#ffd54f', extra: '<polygon points="9,12 11,5 15,11" fill="#f48fb1"/><polygon points="23,12 21,5 17,11" fill="#f48fb1"/><circle cx="16" cy="9" r="3" fill="#ffd54f"/>' },
      husky: { bg: '#607d8b', ac: '#eceff1', extra: '<polygon points="8,13 10,4 15,12" fill="#455a64"/><polygon points="24,13 22,4 17,12" fill="#455a64"/>' },
      rainbow_unicorn: { bg: '#ffffff', ac: '#ff80ab', extra: '<polygon points="14,11 16,2 18,11" fill="#ff80ab"/><polygon points="8,13 10,6 14,12" fill="#ffffff" stroke="#ab47bc" stroke-width="1.2"/><polygon points="24,13 22,6 18,12" fill="#ffffff" stroke="#ab47bc" stroke-width="1.2"/>' },
      eagle: { bg: '#6d4c41', ac: '#ffb300', extra: '<path d="M8 14 Q16 4 24 14 Z" fill="#ffffff"/><polygon points="13,18 19,18 16,23" fill="#ffb300"/>' },
      duck: { bg: '#ffee58', ac: '#ff8f00', extra: '<rect x="12" y="19" width="8" height="3.8" rx="1.8" fill="#ff8f00"/>' },
      cardinal: { bg: '#e53935', ac: '#212121', extra: '<polygon points="12,11 16,3 20,11" fill="#e53935"/><polygon points="13,18 19,18 16,22" fill="#ff7043"/>' },
      phoenix: { bg: '#ff6d00', ac: '#ffea00', extra: '<polygon points="10,12 16,3 22,12" fill="#ffea00"/><polygon points="13,18 19,18 16,22" fill="#ffea00"/>' },
      penguin: { bg: '#263238', ac: '#fff8e1', extra: '<path d="M6.5 16.5 L11.5 12 L10.5 22 Z" fill="#263238"/><path d="M25.5 16.5 L20.5 12 L21.5 22 Z" fill="#263238"/><polygon points="13,19.5 19,19.5 16,23.5" fill="#ffb300"/>' },
      seal: { bg: '#90a4ae', ac: '#eceff1', extra: '<circle cx="10.5" cy="12.5" r="2.2" fill="#78909c"/><circle cx="21.5" cy="12.5" r="2.2" fill="#78909c"/><line x1="7" y1="20" x2="12" y2="20.5" stroke="#eceff1" stroke-width="1.3"/><line x1="25" y1="20" x2="20" y2="20.5" stroke="#eceff1" stroke-width="1.3"/>' },
      bear: { bg: '#6d4c41', ac: '#d7ccc8', extra: '<circle cx="9" cy="11" r="3.8" fill="#5d4037" stroke="#3e2723" stroke-width="1.3"/><circle cx="23" cy="11" r="3.8" fill="#5d4037" stroke="#3e2723" stroke-width="1.3"/><circle cx="9" cy="11" r="1.8" fill="#d7ccc8"/><circle cx="23" cy="11" r="1.8" fill="#d7ccc8"/>' },
      bunny: { bg: '#f8bbd0', ac: '#ffffff', extra: '<ellipse cx="11.5" cy="7.5" rx="2.8" ry="6.2" transform="rotate(-10 11.5 7.5)" fill="#f8bbd0" stroke="#ad1457" stroke-width="1.4"/><ellipse cx="20.5" cy="7.5" rx="2.8" ry="6.2" transform="rotate(10 20.5 7.5)" fill="#f8bbd0" stroke="#ad1457" stroke-width="1.4"/><ellipse cx="11.5" cy="7.8" rx="1.3" ry="3.8" transform="rotate(-10 11.5 7.8)" fill="#ffffff"/><ellipse cx="20.5" cy="7.8" rx="1.3" ry="3.8" transform="rotate(10 20.5 7.8)" fill="#ffffff"/>' },
      peacock: { bg: '#00897b', ac: '#ffd54f', extra: '<line x1="16" y1="10" x2="12" y2="4.5" stroke="#00695c" stroke-width="1.5"/><line x1="16" y1="10" x2="16" y2="3.5" stroke="#00695c" stroke-width="1.5"/><line x1="16" y1="10" x2="20" y2="4.5" stroke="#00695c" stroke-width="1.5"/><circle cx="12" cy="4.2" r="1.9" fill="#ffd54f"/><circle cx="16" cy="3.2" r="1.9" fill="#4dd0e1"/><circle cx="20" cy="4.2" r="1.9" fill="#ffd54f"/>' },
      boar: { bg: '#5d4037', ac: '#ffe0b2', extra: '<polygon points="8,12 10.5,6.5 14,11.5" fill="#4e342e"/><polygon points="24,12 21.5,6.5 18,11.5" fill="#4e342e"/><path d="M10.5 22.5 L8.5 18.5 L12.5 20.5 Z" fill="#ffe0b2"/><path d="M21.5 22.5 L23.5 18.5 L19.5 20.5 Z" fill="#ffe0b2"/>' },
    };
    var catAnimal = root.ChaoPlayCatalog && root.ChaoPlayCatalog.ANIMALS && root.ChaoPlayCatalog.ANIMALS[animalId];
    var d = map[animalId] || {};
    var bg = (catAnimal && catAnimal.color) || d.bg || '#4fc3f7';
    var ac = (catAnimal && catAnimal.accent) || d.ac || '#e1f5fe';
    var extra = d.extra || ('<circle cx="9.5" cy="11.5" r="3.4" fill="' + ac + '" stroke="#37474f" stroke-width="1.2"/><circle cx="22.5" cy="11.5" r="3.4" fill="' + ac + '" stroke="#37474f" stroke-width="1.2"/>');
    return wrap(
      extra +
      '<circle cx="16" cy="18" r="8.5" fill="' + bg + '" stroke="#37474f" stroke-width="1.8"/>' +
      '<ellipse cx="16" cy="21.5" rx="4.2" ry="2.4" fill="' + ac + '" opacity="0.65"/>' +
      '<circle cx="13" cy="17" r="1.4" fill="#212121"/><circle cx="19" cy="17" r="1.4" fill="#212121"/>',
      size
    );
  }

  function svgToDataUrl(svgStr) {
    var s = String(svgStr || '');
    if (s.indexOf('xmlns=') < 0) {
      s = s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    }
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  }

  function animalDataUrl(animalId, size) {
    return svgToDataUrl(animal(animalId, size || 42));
  }

  function hat(hatId, size) {
    if (hatId === 'bucket' || hatId === 'golden_bucket') {
      var fill = hatId === 'golden_bucket' ? '#ffd700' : '#90a4ae';
      var stroke = hatId === 'golden_bucket' ? '#b8860b' : '#37474f';
      return wrap(
        '<polygon points="9,23 11,9 21,9 23,23" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2" stroke-linejoin="round"/>' +
        '<ellipse cx="16" cy="23" rx="8.5" ry="2.6" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2"/>' +
        '<path d="M8.5 19A8 7 0 0023.5 19" fill="none" stroke="' + stroke + '" stroke-width="1.8"/>',
        size
      );
    }
    if (hatId === 'cardboard_box') {
      return wrap(
        '<path d="M6 12L3 17L6 20V25H26V20L29 17L26 12H6Z" fill="#b88f54" stroke="#6d4c41" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<rect x="6" y="10" width="20" height="15" rx="1.5" fill="#c49a60" stroke="#6d4c41" stroke-width="2"/>' +
        '<circle cx="12" cy="18" r="2.8" fill="#100d0a" stroke="#7c5a2c" stroke-width="1"/>' +
        '<circle cx="20" cy="18" r="2.8" fill="#100d0a" stroke="#7c5a2c" stroke-width="1"/>' +
        '<line x1="6" y1="12.5" x2="26" y2="12.5" stroke="#d9c29c" stroke-width="1.4"/>',
        size
      );
    }
    if (hatId === 'bush_branch') {
      return wrap(
        '<line x1="16" y1="26" x2="16" y2="10" stroke="#6d4c41" stroke-width="3" stroke-linecap="round"/>' +
        '<ellipse cx="11" cy="14" rx="5.5" ry="3" transform="rotate(-24 11 14)" fill="#66bb6a" stroke="#2e7d32" stroke-width="1.4"/>' +
        '<ellipse cx="21" cy="13" rx="5" ry="2.8" transform="rotate(24 21 13)" fill="#81c784" stroke="#2e7d32" stroke-width="1.4"/>' +
        '<ellipse cx="16" cy="8" rx="4.5" ry="2.6" fill="#66bb6a" stroke="#2e7d32" stroke-width="1.4"/>',
        size
      );
    }
    if (hatId === 'traffic_cone') {
      return wrap(
        '<polygon points="16,5 24,24 8,24" fill="#ff6f00" stroke="#bf360c" stroke-width="2" stroke-linejoin="round"/>' +
        '<rect x="11" y="14.5" width="10" height="3.6" fill="#ffffff"/>' +
        '<rect x="5" y="23.5" width="22" height="3.5" rx="1.5" fill="#ff6f00" stroke="#bf360c" stroke-width="1.6"/>',
        size
      );
    }
    if (hatId === 'rubber_ducky') {
      return wrap(
        '<ellipse cx="15" cy="20" rx="8.5" ry="6" fill="#ffeb3b" stroke="#f57f17" stroke-width="1.8"/>' +
        '<circle cx="20" cy="12" r="5.5" fill="#ffeb3b" stroke="#f57f17" stroke-width="1.8"/>' +
        '<polygon points="24,11 29,13 24,15" fill="#ff7043"/>' +
        '<circle cx="21.5" cy="11" r="1.3" fill="#212121"/>',
        size
      );
    }
    if (hatId === 'flower_pot') {
      return wrap(
        '<polygon points="10,25 12,15 20,15 22,25" fill="#d8704a" stroke="#8d3f22" stroke-width="1.8"/>' +
        '<line x1="16" y1="15" x2="16" y2="9" stroke="#66bb6a" stroke-width="2.4"/>' +
        '<circle cx="16" cy="8" r="4" fill="#f06292"/><circle cx="16" cy="8" r="1.8" fill="#ffd54f"/>',
        size
      );
    }
    // tiny_crown
    return wrap(
      '<path d="M6 23L5 11L11.5 16L16 8L20.5 16L27 11L26 23Z" fill="#ffd54f" stroke="#b8860b" stroke-width="2" stroke-linejoin="round"/>' +
      '<circle cx="16" cy="19" r="2.2" fill="#e91e63"/>',
      size
    );
  }

  function ui(name, size, tint) {
    switch (name) {
      case 'gear':
        return wrap(
          '<path d="M13.3 3h5.4l.9 3.6c.9.3 1.7.7 2.5 1.3l3.4-1.3 2.7 4.7-2.6 2.5c.1.7.2 1.5.2 2.2s-.1 1.5-.2 2.2l2.6 2.5-2.7 4.7-3.4-1.3c-.8.6-1.6 1-2.5 1.3L18.7 29h-5.4l-.9-3.6c-.9-.3-1.7-.7-2.5-1.3l-3.4 1.3-2.7-4.7 2.6-2.5A9.3 9.3 0 016.2 16c0-.7.1-1.5.2-2.2l-2.6-2.5 2.7-4.7 3.4 1.3c.8-.6 1.6-1 2.5-1.3L13.3 3z" fill="currentColor"/>' +
          '<circle cx="16" cy="16" r="4.6" fill="#ffffff"/>',
          size
        );
      case 'sound_on':
        return wrap(
          '<path d="M5 12h5l7-6v20l-7-6H5z" fill="currentColor"/>' +
          '<path d="M21 11a7 7 0 010 10M24.5 7.5a12 12 0 010 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
          size
        );
      case 'sound_off':
        return wrap(
          '<path d="M5 12h5l7-6v20l-7-6H5z" fill="currentColor" opacity="0.55"/>' +
          '<path d="M21 12l7 8M28 12l-7 8" stroke="#ef5350" stroke-width="2.8" stroke-linecap="round"/>',
          size
        );
      case 'voice':
        return wrap(
          '<rect x="11.5" y="4" width="9" height="14" rx="4.5" fill="currentColor"/>' +
          '<path d="M7 15a9 9 0 0018 0M16 24v4M11 28h10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
          size
        );
      case 'fullscreen':
        return wrap(
          '<path d="M5 12V5h7M20 5h7v7M27 20v7h-7M12 27H5v-7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
          size
        );
      case 'lock':
        return wrap(
          '<rect x="7" y="14" width="18" height="13" rx="3" fill="#90a4ae" stroke="#37474f" stroke-width="2"/>' +
          '<path d="M11 14v-3a5 5 0 0110 0v3" fill="none" stroke="#37474f" stroke-width="2.8"/>' +
          '<circle cx="16" cy="20.5" r="2" fill="#37474f"/>',
          size
        );
      case 'trophy':
        return wrap(
          '<path d="M9 6h14v7a7 7 0 01-14 0V6z" fill="#ffd54f" stroke="#b8860b" stroke-width="2"/>' +
          '<path d="M9 8H5v3a4 4 0 004 4M23 8h4v3a4 4 0 01-4 4" fill="none" stroke="#b8860b" stroke-width="2"/>' +
          '<rect x="14" y="20" width="4" height="4" fill="#b8860b"/><rect x="10" y="24" width="12" height="3" rx="1" fill="#ffd54f" stroke="#b8860b" stroke-width="1.6"/>',
          size
        );
      case 'medal':
        return wrap(
          '<polygon points="9,3 14.5,14 11,14 5.5,3" fill="#1d4ed8"/>' +
          '<polygon points="23,3 17.5,14 21,14 26.5,3" fill="#d32f2f"/>' +
          '<polygon points="13,3 16,13.5 19,3" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.6"/>' +
          '<circle cx="16" cy="20.5" r="8.5" fill="#ffd54f" stroke="#b45309" stroke-width="2.2"/>' +
          '<circle cx="16" cy="20.5" r="6" fill="#ffec80" stroke="#d97706" stroke-width="1.4"/>' +
          '<circle cx="14" cy="20" r="1.8" fill="none" stroke="#1d4ed8" stroke-width="1.3"/>' +
          '<circle cx="18" cy="20" r="1.8" fill="none" stroke="#d32f2f" stroke-width="1.3"/>' +
          '<circle cx="16" cy="22.1" r="1.8" fill="none" stroke="#16a34a" stroke-width="1.3"/>',
          size
        );
      case 'belt':
        return wrap(
          '<rect x="2" y="11" width="28" height="10" rx="3.5" fill="#1e293b" stroke="#0f172a" stroke-width="1.8"/>' +
          '<rect x="4" y="12.8" width="4.8" height="6.4" rx="1.2" fill="#ffd54f" stroke="#b45309" stroke-width="1.2"/>' +
          '<rect x="23.2" y="12.8" width="4.8" height="6.4" rx="1.2" fill="#ffd54f" stroke="#b45309" stroke-width="1.2"/>' +
          '<rect x="9.5" y="9" width="13" height="14" rx="3" fill="#ffd54f" stroke="#b45309" stroke-width="2"/>' +
          '<rect x="11.8" y="11.4" width="8.4" height="9.2" rx="1.8" fill="#1e293b"/>' +
          '<polygon points="16,12.2 19,16 16,19.8 13,16" fill="#ffec80" stroke="#d97706" stroke-width="1"/>' +
          '<circle cx="16" cy="16" r="1.5" fill="#ef4444"/>',
          size
        );
      case 'play':
        return wrap('<polygon points="9,6 26,16 9,26" fill="currentColor"/>', size);
      case 'close':
        return wrap('<path d="M8 8l16 16M24 8L8 24" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>', size);
      case 'plus':
        return wrap('<path d="M16 6v20M6 16h20" stroke="currentColor" stroke-width="3.8" stroke-linecap="round"/>', size);
      case 'pencil':
        return wrap(
          '<path d="M6 26l4-1 14-14-3-3L7 22l-1 4z" fill="#ffca28" stroke="#6d4c41" stroke-width="2" stroke-linejoin="round"/>' +
          '<path d="M21 8l3 3 2-2-3-3-2 2z" fill="#f06292" stroke="#6d4c41" stroke-width="1.6"/>',
          size
        );
      case 'puzzle':
        return wrap(
          '<path d="M7 10h6a3 3 0 116 0h6v6a3 3 0 110 6v4H7v-6a3 3 0 110-6v-4z" fill="#4dd0e1" stroke="#006064" stroke-width="2" stroke-linejoin="round"/>',
          size
        );
      case 'board':
        return wrap(
          '<rect x="5" y="6" width="22" height="19" rx="3" fill="#dca974" stroke="#6d4c41" stroke-width="2.2"/>' +
          '<rect x="8.5" y="10" width="6.5" height="5" fill="#29b6f6"/><rect x="17" y="10" width="6.5" height="5" fill="#ff7043"/>' +
          '<rect x="8.5" y="17" width="6.5" height="5" fill="#66bb6a"/><rect x="17" y="17" width="6.5" height="5" fill="#ab47bc"/>',
          size
        );
      case 'shop':
        return wrap(
          '<path d="M5 12l2-6h18l2 6z" fill="#ff6f91" stroke="#880e4f" stroke-width="2" stroke-linejoin="round"/>' +
          '<rect x="7" y="12" width="18" height="14" rx="2" fill="#fff8e1" stroke="#6d4c41" stroke-width="2"/>' +
          '<rect x="13" y="17" width="6" height="9" fill="#8d6e63"/>',
          size
        );
      case 'shrine':
        return wrap(
          '<ellipse cx="16" cy="24" rx="11" ry="3.5" fill="#eceff1" stroke="#607d8b" stroke-width="2"/>' +
          '<polygon points="16,5 21,14 16,22 11,14" fill="#ffd54f" stroke="#b8860b" stroke-width="1.8" stroke-linejoin="round"/>',
          size
        );
      case 'heart':
        return wrap('<path d="M16 26C16 26 5 19 5 11.8A5.8 5.8 0 0116 9.5A5.8 5.8 0 0127 11.8C27 19 16 26 16 26Z" fill="#ec407a" stroke="#880e4f" stroke-width="1.8"/>', size);
      case 'bonk':
        return wrap(
          '<polygon points="16,4 19.5,11 27,9 22,15.5 28,20 20.5,20.5 20,28 15,21.5 8,25 10.5,18 4,14 11.5,12.5 11,5" fill="#fff176" stroke="#f57f17" stroke-width="1.8" stroke-linejoin="round"/>',
          size
        );
      case 'star':
        return wrap('<polygon points="16,3.5 19.8,11.5 28.5,12.6 22,18.6 23.7,27.2 16,23 8.3,27.2 10,18.6 3.5,12.6 12.2,11.5" fill="#ffd54f" stroke="#b8860b" stroke-width="1.8" stroke-linejoin="round"/>', size);
      case 'circle':
        return wrap('<circle cx="16" cy="16" r="11" fill="#29b6f6" stroke="#01579b" stroke-width="2.2"/>', size);
      case 'diamond':
        return wrap('<polygon points="16,3 27,16 16,29 5,16" fill="#ab47bc" stroke="#4a148c" stroke-width="2.2" stroke-linejoin="round"/>', size);
      case 'ring':
        return wrap('<circle cx="16" cy="16" r="10" fill="none" stroke="#ffd54f" stroke-width="5"/><circle cx="16" cy="16" r="10" fill="none" stroke="#c77c02" stroke-width="1.4"/>', size);
      case 'cloud':
        return wrap('<path d="M9 22h14a5 5 0 001-9.9A6.5 6.5 0 0011.5 10 4.5 4.5 0 009 22z" fill="#81d4fa" stroke="#0277bd" stroke-width="2" stroke-linejoin="round"/>', size);
      case 'sun':
        return wrap('<circle cx="16" cy="16" r="7" fill="#ffca28" stroke="#f57f17" stroke-width="2"/><path d="M16 3v3M16 26v3M3 16h3M26 16h3M7 7l2 2M23 23l2 2M25 7l-2 2M9 23l-2 2" stroke="#f57f17" stroke-width="2.4" stroke-linecap="round"/>', size);
      case 'leaf':
        return wrap('<path d="M7 25C7 13 15 6 25 6C25 16 18 25 7 25Z" fill="#66bb6a" stroke="#2e7d32" stroke-width="2"/><path d="M7 25L20 12" stroke="#e8f5e9" stroke-width="1.8" stroke-linecap="round"/>', size);
      case 'drop':
        return wrap('<path d="M16 4C16 4 7 14 7 20a9 9 0 0018 0C25 14 16 4 16 4Z" fill="#29b6f6" stroke="#01579b" stroke-width="2"/>', size);
      case 'flower':
        return wrap(
          '<circle cx="16" cy="9" r="4.5" fill="#f48fb1"/><circle cx="23" cy="15" r="4.5" fill="#f48fb1"/>' +
          '<circle cx="20" cy="23" r="4.5" fill="#f48fb1"/><circle cx="12" cy="23" r="4.5" fill="#f48fb1"/><circle cx="9" cy="15" r="4.5" fill="#f48fb1"/>' +
          '<circle cx="16" cy="16" r="4.8" fill="#ffd54f" stroke="#f57f17" stroke-width="1.4"/>',
          size
        );
      case 'home':
        return wrap('<path d="M5 16L16 6l11 10v10a1 1 0 01-1 1h-6v-7h-8v7H6a1 1 0 01-1-1V16z" fill="currentColor"/>', size);
      case 'daycare':
        return wrap(
          '<path d="M4 15.5L16 5l12 10.5v1.5H4z" fill="#ab47bc" stroke="#6a1b9a" stroke-width="1.8" stroke-linejoin="round"/>' +
          '<rect x="7" y="15.5" width="18" height="12" rx="2.5" fill="#f3e5f5" stroke="#6a1b9a" stroke-width="1.8"/>' +
          '<path d="M16 25c0 0-5-3.2-5-6.2a2.6 2.6 0 015-1.1 2.6 2.6 0 015 1.1c0 3-5 6.2-5 6.2z" fill="#ec407a" stroke="#880e4f" stroke-width="1.2" stroke-linejoin="round"/>',
          size
        );
      case 'capsule':
        return wrap(
          '<circle cx="16" cy="16" r="12" fill="#4fc3f7" stroke="#0277bd" stroke-width="2.2"/>' +
          '<path d="M4 16h24" stroke="#0277bd" stroke-width="2.4"/>' +
          '<path d="M4 16a12 12 0 0024 0z" fill="#fff59d" stroke="#0277bd" stroke-width="2.2"/>' +
          '<circle cx="16" cy="16" r="3.8" fill="#ffffff" stroke="#0277bd" stroke-width="2"/>',
          size
        );
      case 'chest':
        return wrap(
          '<path d="M4 14C4 9.5 7.5 7 12 7H20C24.5 7 28 9.5 28 14V16H4V14Z" fill="#a1622a" stroke="#532e0f" stroke-width="2" stroke-linejoin="round"/>' +
          '<rect x="4" y="15" width="24" height="12" rx="2.5" fill="#c77d36" stroke="#532e0f" stroke-width="2" stroke-linejoin="round"/>' +
          '<rect x="8" y="7.5" width="3.2" height="19" fill="#ffd54f" stroke="#8a5a00" stroke-width="1"/>' +
          '<rect x="20.8" y="7.5" width="3.2" height="19" fill="#ffd54f" stroke="#8a5a00" stroke-width="1"/>' +
          '<path d="M4 15.5H28" stroke="#532e0f" stroke-width="2.2"/>' +
          '<rect x="13" y="13" width="6" height="6.5" rx="1.5" fill="#ffe066" stroke="#7c4d00" stroke-width="1.6"/>' +
          '<circle cx="16" cy="15.8" r="1.2" fill="#532e0f"/>' +
          '<path d="M8.5 11C10.5 9.8 12.2 9.4 14 9.4" stroke="#f3cfa2" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>',
          size
        );
      case 'drive':
        return wrap(
          '<rect x="7" y="9" width="18" height="14" rx="5" fill="' + (tint || '#4dd0e1') + '" stroke="#263238" stroke-width="2"/>' +
          '<circle cx="16" cy="16" r="4" fill="#ffffff" opacity="0.85"/>',
          size
        );
      case 'doctor':
        return wrap(
          '<rect x="6" y="7" width="20" height="21" rx="3.5" fill="#fffdf8" stroke="#0277bd" stroke-width="2"/>' +
          '<rect x="11" y="4" width="10" height="5" rx="2" fill="#4fc3f7" stroke="#0277bd" stroke-width="1.6"/>' +
          '<rect x="14" y="12.5" width="4" height="10" rx="1" fill="#ef5350"/>' +
          '<rect x="11" y="15.5" width="10" height="4" rx="1" fill="#ef5350"/>',
          size
        );
      case 'helper':
        return wrap(
          '<circle cx="16" cy="11" r="5.5" fill="' + (tint || '#2196f3') + '" stroke="#1e293b" stroke-width="1.8"/>' +
          '<path d="M7 26C7 20 11 17 16 17C21 17 25 20 25 26" fill="' + (tint || '#2196f3') + '" stroke="#1e293b" stroke-width="1.8" stroke-linecap="round"/>' +
          '<polygon points="24,5 25.4,8 28.5,8.3 26.2,10.3 26.9,13.4 24,11.8 21.1,13.4 21.8,10.3 19.5,8.3 22.6,8" fill="#ffd54f" stroke="#b8860b" stroke-width="1"/>',
          size
        );
      case 'pointer':
        return wrap(
          '<path d="M12 13V7a2 2 0 114 0v6h2a2 2 0 114 0v1h1.5a2 2 0 114 0v6a7 7 0 01-7 7h-5a6 6 0 01-6-6v-6a2 2 0 112.5-2z" fill="#ffffff" stroke="#243b53" stroke-width="2" stroke-linejoin="round"/>',
          size
        );
      case 'alert':
        return wrap(
          '<rect x="13" y="4" width="6" height="16" rx="3" fill="#56f014" stroke="#1b5e20" stroke-width="1.8"/>' +
          '<circle cx="16" cy="25.5" r="3.4" fill="#56f014" stroke="#1b5e20" stroke-width="1.8"/>',
          size
        );
      case 'download':
        return wrap('<path d="M16 5v14M10 13l6 6 6-6M6 26h20" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>', size);
      case 'trash':
        return wrap('<path d="M6 9h20M12 9V5h8v4M8 9l1.5 18h13L24 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>', size);
      case 'bag':
        return wrap('<rect x="6" y="10" width="20" height="17" rx="4" fill="#ffca28" stroke="#c77c02" stroke-width="2"/><path d="M11 10V8a5 5 0 0110 0v2" fill="none" stroke="#c77c02" stroke-width="2.4"/>', size);
      case 'storage':
        return wrap(
          '<rect x="5" y="12" width="22" height="15" rx="3" fill="#ffca28" stroke="#8d5524" stroke-width="2.2"/>' +
          '<path d="M4 12l2.5-5.5h19L28 12z" fill="#ff8a65" stroke="#8d5524" stroke-width="2.2" stroke-linejoin="round"/>' +
          '<rect x="13" y="13.5" width="6" height="5" rx="1.4" fill="#fff8e1" stroke="#8d5524" stroke-width="1.8"/>' +
          '<line x1="6" y1="22" x2="26" y2="22" stroke="#d9822b" stroke-width="1.6"/>',
          size
        );
      case 'hero':
        return wrap('<ellipse cx="16" cy="16" rx="11" ry="5" fill="none" stroke="#ffd54f" stroke-width="4"/>', size);
      case 'dark':
        return wrap('<polygon points="16,4 23,16 16,28 9,16" fill="#ff1744" stroke="#7b1fa2" stroke-width="2.2"/>', size);
      case 'neutral':
        return wrap('<circle cx="16" cy="16" r="8" fill="#ffeb3b" stroke="#f57f17" stroke-width="2.2"/>', size);
      case 'classroom':
        return wrap(
          '<polygon points="16,5 30,12 16,19 2,12" fill="#3949ab" stroke="#1a237e" stroke-width="1.8" stroke-linejoin="round"/>' +
          '<path d="M8 15.5V22c0 2.2 3.6 4 8 4s8-1.8 8-4v-6.5" fill="#5c6bc0" stroke="#1a237e" stroke-width="1.8" stroke-linejoin="round"/>' +
          '<line x1="27" y1="13.5" x2="27" y2="23" stroke="#ffd54f" stroke-width="2.2" stroke-linecap="round"/>' +
          '<circle cx="27" cy="24" r="2.2" fill="#ffd54f" stroke="#b8860b" stroke-width="1"/>',
          size
        );
      case 'zoom_in':
        return wrap(
          '<circle cx="14" cy="14" r="9.2" fill="#ffffff" fill-opacity="0.3" stroke="currentColor" stroke-width="3.2"/>' +
          '<line x1="20.8" y1="20.8" x2="28" y2="28" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>' +
          '<path d="M14 9.5v9M9.5 14h9" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>',
          size
        );
      case 'zoom_out':
        return wrap(
          '<circle cx="14" cy="14" r="9.2" fill="#ffffff" fill-opacity="0.3" stroke="currentColor" stroke-width="3.2"/>' +
          '<line x1="20.8" y1="20.8" x2="28" y2="28" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>' +
          '<path d="M9.5 14h9" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>',
          size
        );
      default:
        return wrap('<circle cx="16" cy="16" r="9" fill="#4dd0e1"/>', size);
    }
  }

  function classIcon(classId, size) {
    switch (classId) {
      case 'band':
        return wrap(
          '<path d="M6 17h12l7-6v12l-7-6H6z" fill="#ffd54f" stroke="#8d6e00" stroke-width="2" stroke-linejoin="round"/>' +
          '<rect x="4" y="15" width="4" height="4" rx="1" fill="#ffb300" stroke="#8d6e00" stroke-width="1.5"/>' +
          '<line x1="11" y1="12" x2="11" y2="17" stroke="#8d6e00" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="15" y1="12" x2="15" y2="17" stroke="#8d6e00" stroke-width="2" stroke-linecap="round"/>' +
          '<path d="M27 12c1.8 1.8 1.8 6.2 0 8" fill="none" stroke="#ff7043" stroke-width="2" stroke-linecap="round"/>',
          size
        );
      case 'archeology':
        return wrap(
          '<path d="M6 25c2-6 7-10 10-10s8 4 10 10z" fill="#c99b63" stroke="#6d4c41" stroke-width="2" stroke-linejoin="round"/>' +
          '<polygon points="14,13 18,13 16,5" fill="#cfd8dc" stroke="#455a64" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<line x1="16" y1="13" x2="16" y2="18" stroke="#6d4c41" stroke-width="2.4" stroke-linecap="round"/>' +
          '<circle cx="20" cy="21" r="2.6" fill="#ffd54f" stroke="#8d6e00" stroke-width="1.4"/>',
          size
        );
      case 'choir':
        return wrap(
          '<path d="M12 22V9l13-3v13" fill="none" stroke="#ad1457" stroke-width="2.5" stroke-linejoin="round"/>' +
          '<circle cx="9.5" cy="22.5" r="3.6" fill="#f06292" stroke="#880e4f" stroke-width="1.8"/>' +
          '<circle cx="22.5" cy="19.5" r="3.6" fill="#f06292" stroke="#880e4f" stroke-width="1.8"/>' +
          '<line x1="12" y1="13.5" x2="25" y2="10.5" stroke="#ad1457" stroke-width="2"/>',
          size
        );
      case 'pe':
        return wrap(
          '<line x1="6" y1="16" x2="26" y2="16" stroke="#455a64" stroke-width="3" stroke-linecap="round"/>' +
          '<rect x="4" y="10" width="5" height="12" rx="1.8" fill="#43a047" stroke="#1b5e20" stroke-width="1.8"/>' +
          '<rect x="23" y="10" width="5" height="12" rx="1.8" fill="#43a047" stroke="#1b5e20" stroke-width="1.8"/>' +
          '<rect x="9" y="12.5" width="2.8" height="7" rx="1" fill="#66bb6a" stroke="#1b5e20" stroke-width="1.4"/>' +
          '<rect x="20.2" y="12.5" width="2.8" height="7" rx="1" fill="#66bb6a" stroke="#1b5e20" stroke-width="1.4"/>',
          size
        );
      case 'drama':
        return wrap(
          '<path d="M7 9c0 8 2 16 9 18 7-2 9-10 9-18-3 1.5-15 1.5-18 0z" fill="#fff8e1" stroke="#6a1b9a" stroke-width="2" stroke-linejoin="round"/>' +
          '<path d="M10.5 14.5c1-1.6 2.6-1.6 3.6 0M17.9 14.5c1-1.6 2.6-1.6 3.6 0" fill="none" stroke="#6a1b9a" stroke-width="2" stroke-linecap="round"/>' +
          '<path d="M11.5 19c1.2 3.2 7.8 3.2 9 0z" fill="#ab47bc" stroke="#6a1b9a" stroke-width="1.4" stroke-linejoin="round"/>',
          size
        );
      case 'history':
        return wrap(
          '<rect x="7" y="7" width="16" height="18" rx="2.5" fill="#f5e1b8" stroke="#6d4c41" stroke-width="2"/>' +
          '<line x1="10.5" y1="12" x2="19.5" y2="12" stroke="#8d6e63" stroke-width="1.8" stroke-linecap="round"/>' +
          '<line x1="10.5" y1="16" x2="17.5" y2="16" stroke="#8d6e63" stroke-width="1.8" stroke-linecap="round"/>' +
          '<circle cx="21" cy="20" r="4.5" fill="#b3e5fc" stroke="#455a64" stroke-width="2"/>' +
          '<line x1="24.2" y1="23.2" x2="28" y2="27" stroke="#5d4037" stroke-width="2.6" stroke-linecap="round"/>',
          size
        );
      case 'science':
        return wrap(
          '<path d="M13 6h6v6l6.5 12a2 2 0 01-1.8 3H8.3a2 2 0 01-1.8-3L13 12V6z" fill="#e0f7fa" stroke="#006064" stroke-width="2" stroke-linejoin="round"/>' +
          '<path d="M9.5 19.5h13l2 4.5a1 1 0 01-.9 1.5H8.4a1 1 0 01-.9-1.5l2-4.5z" fill="#26c6da"/>' +
          '<circle cx="14" cy="22" r="1.4" fill="#ffffff"/><circle cx="18.5" cy="14" r="1.6" fill="#80deea"/><circle cx="15" cy="9.5" r="1.3" fill="#4dd0e1"/>',
          size
        );
      case 'smithing':
        return wrap(
          '<path d="M5 18h22l-3 5h-4v4h-8v-4H8z" fill="#607d8b" stroke="#263238" stroke-width="2" stroke-linejoin="round"/>' +
          '<rect x="14" y="6" width="9" height="5" rx="1" fill="#455a64" stroke="#263238" stroke-width="1.8"/>' +
          '<line x1="14" y1="9" x2="8" y2="14" stroke="#8d6e63" stroke-width="2.8" stroke-linecap="round"/>' +
          '<circle cx="22" cy="14" r="1.5" fill="#ffab00"/>',
          size
        );
      case 'farming':
        return wrap(
          '<rect x="7" y="13" width="12" height="10" rx="2.5" fill="#4fc3f7" stroke="#0277bd" stroke-width="2"/>' +
          '<path d="M19 16l6-4" stroke="#0277bd" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M7 15c-3 0-3 6 0 6" fill="none" stroke="#0277bd" stroke-width="2"/>' +
          '<path d="M23 25c0-3 2-5 4-5-1 3-2 5-4 5zM23 25c0-3-2-5-4-5 1 3 2 5 4 5z" fill="#66bb6a" stroke="#2e7d32" stroke-width="1.2"/>',
          size
        );
      case 'baking':
        return wrap(
          '<path d="M8 17c0-5 16-5 16 0z" fill="#f48fb1" stroke="#ad1457" stroke-width="1.8" stroke-linejoin="round"/>' +
          '<polygon points="9,17 23,17 21,26 11,26" fill="#ffd54f" stroke="#a66d00" stroke-width="2" stroke-linejoin="round"/>' +
          '<circle cx="16" cy="9.5" r="2.6" fill="#ef5350" stroke="#b71c1c" stroke-width="1.4"/>',
          size
        );
      case 'fishing':
        return wrap(
          '<path d="M5 24C10 14 17 8 24 7" fill="none" stroke="#6d4c41" stroke-width="2.6" stroke-linecap="round"/>' +
          '<line x1="24" y1="7" x2="24" y2="19" stroke="#546e7a" stroke-width="1.6"/>' +
          '<circle cx="24" cy="21" r="3.4" fill="#ef5350" stroke="#b71c1c" stroke-width="1.4"/>' +
          '<path d="M20.6 21a3.4 3.4 0 006.8 0z" fill="#ffffff"/>',
          size
        );
      case 'weaving':
        return wrap(
          '<circle cx="16" cy="16" r="10.5" fill="#fff8e1" stroke="#8d6e63" stroke-width="2.6"/>' +
          '<path d="M9 12c5 2 9 2 14 0M8 16c6 2 10 2 16 0M9 20c5 2 9 2 14 0" fill="none" stroke="#ec407a" stroke-width="2.2" stroke-linecap="round"/>' +
          '<line x1="12" y1="8" x2="20" y2="24" stroke="#4fc3f7" stroke-width="2" stroke-linecap="round"/>',
          size
        );
      case 'tailoring':
        return wrap(
          '<circle cx="10" cy="23" r="3.6" fill="none" stroke="#ec407a" stroke-width="2.4"/>' +
          '<circle cx="22" cy="23" r="3.6" fill="none" stroke="#ec407a" stroke-width="2.4"/>' +
          '<line x1="12" y1="20" x2="22" y2="6" stroke="#90a4ae" stroke-width="2.6" stroke-linecap="round"/>' +
          '<line x1="20" y1="20" x2="10" y2="6" stroke="#607d8b" stroke-width="2.6" stroke-linecap="round"/>',
          size
        );
      case 'jestering':
        return wrap(
          '<circle cx="16" cy="8.5" r="4" fill="#ef5350" stroke="#b71c1c" stroke-width="1.8"/>' +
          '<circle cx="8.5" cy="19.5" r="4" fill="#ffd54f" stroke="#b8860b" stroke-width="1.8"/>' +
          '<circle cx="23.5" cy="19.5" r="4" fill="#42a5f5" stroke="#0d47a1" stroke-width="1.8"/>' +
          '<path d="M9 14c1.5-3 4-5 4-5M19 9c1.5 1 3 3 4 5" fill="none" stroke="#90a4ae" stroke-width="1.6" stroke-dasharray="2 2" stroke-linecap="round"/>',
          size
        );
      case 'cooking':
        return wrap(
          '<ellipse cx="14" cy="18" rx="9" ry="5" fill="#455a64" stroke="#263238" stroke-width="2"/>' +
          '<ellipse cx="14" cy="17.5" rx="6.2" ry="3" fill="#ffca28" stroke="#c77c02" stroke-width="1.4"/>' +
          '<line x1="22" y1="18" x2="29" y2="15" stroke="#5d4037" stroke-width="3.2" stroke-linecap="round"/>' +
          '<path d="M11 10c0-2 1.5-2 1.5-4M16 10c0-2 1.5-2 1.5-4" fill="none" stroke="#90a4ae" stroke-width="1.8" stroke-linecap="round"/>',
          size
        );
      case 'woodcutting':
        return wrap(
          '<ellipse cx="12" cy="21" rx="6.5" ry="4" fill="#d7a86e" stroke="#6d4c41" stroke-width="2"/>' +
          '<rect x="5.5" y="21" width="13" height="5" fill="#8d5524" stroke="#5d4037" stroke-width="1.8"/>' +
          '<path d="M16 6l8 3-2 7-7-3z" fill="#b0bec5" stroke="#37474f" stroke-width="1.8" stroke-linejoin="round"/>' +
          '<line x1="17" y1="12" x2="26" y2="23" stroke="#8d6e63" stroke-width="2.8" stroke-linecap="round"/>',
          size
        );
      case 'painting':
        return wrap(
          '<path d="M16 6c-6 0-11 4.2-11 9.8 0 5.4 4.2 9.2 9 9.2 1.6 0 2.6-1 2.6-2.2 0-1.4-1.2-2.2-.8-3.4.5-1.3 2.4-1.1 4.2-1.1 4.1 0 7-2.6 7-5.8C27 8.8 22 6 16 6z" fill="#ffe0b2" stroke="#8d6e63" stroke-width="2"/>' +
          '<circle cx="11" cy="12" r="2.1" fill="#ef5350"/>' +
          '<circle cx="16.5" cy="10.2" r="2.1" fill="#ffca28"/>' +
          '<circle cx="21.5" cy="12.8" r="2.1" fill="#42a5f5"/>' +
          '<circle cx="10.5" cy="18" r="2" fill="#66bb6a"/>',
          size
        );
      default:
        return ui('classroom', size);
    }
  }

  function puzzleShape(shapeId, size) {
    if (shapeId.indexOf('hat_') === 0) return hat(shapeId.slice(4), size);
    if (shapeId === 'egg_blue') return egg('#42a5f5', '#1565c0', size);
    if (shapeId === 'egg_pink') return egg('#f06292', '#ad1457', size);
    if (['berry', 'garden_fruit', 'star_fruit', 'peach', 'heart_fruit'].indexOf(shapeId) >= 0) return fruit(shapeId, size);
    return ui(shapeId, size);
  }

  root.ChaoPlayIcons = {
    coin: coin,
    stat: stat,
    fruit: fruit,
    egg: egg,
    animal: animal,
    animalDataUrl: animalDataUrl,
    svgToDataUrl: svgToDataUrl,
    hat: hat,
    ui: ui,
    classIcon: classIcon,
    puzzleShape: puzzleShape,
  };
})(typeof window !== 'undefined' ? window : globalThis);
