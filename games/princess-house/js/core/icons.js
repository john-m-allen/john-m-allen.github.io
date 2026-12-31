/* Handcrafted inline SVG icon library for Princess House (ZERO Unicode emojis). */

const BASE_ATTRS = 'viewBox="0 0 64 64" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

export const SVG_ICONS = Object.freeze({
  house: `<svg ${BASE_ATTRS}>
    <path d="M10 31L32 13l22 18v21a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V31z" fill="#fff5f9" stroke="#b84b76" stroke-width="4"/>
    <path d="M6 31L32 10l26 21" fill="none" stroke="#ec407a" stroke-width="5"/>
    <path d="M25 56V40a7 7 0 0 1 14 0v16" fill="#f9a8c9" stroke="#b84b76" stroke-width="3.5"/>
    <path d="M26 26l-3-8 6 4 3-6 3 6 6-4-3 8z" fill="#ffd966" stroke="#b87e00" stroke-width="2.5"/>
  </svg>`,

  bedroom: `<svg ${BASE_ATTRS}>
    <path d="M10 36h44v14H10z" fill="#f8bbd0" stroke="#ad3b67" stroke-width="3.5"/>
    <rect x="14" y="26" width="36" height="12" rx="6" fill="#fff8fb" stroke="#ad3b67" stroke-width="3.5"/>
    <rect x="16" y="18" width="14" height="10" rx="5" fill="#ffd6e7" stroke="#ad3b67" stroke-width="3"/>
    <rect x="34" y="18" width="14" height="10" rx="5" fill="#e6d1ff" stroke="#ad3b67" stroke-width="3"/>
    <path d="M10 50v5M54 50v5" stroke="#ad3b67" stroke-width="4"/>
    <path d="M32 8l2.5 5 5 2.5-5 2.5L32 23l-2.5-5-5-2.5 5-2.5z" fill="#ffd966" stroke="#b87e00" stroke-width="2"/>
  </svg>`,

  dining: `<svg ${BASE_ATTRS}>
    <path d="M16 32h26v6a13 13 0 0 1-26 0z" fill="#ffe6f0" stroke="#b84b76" stroke-width="3.5"/>
    <path d="M42 33h5a6 6 0 0 1 0 12h-6" stroke="#b84b76" stroke-width="3.5"/>
    <ellipse cx="29" cy="51" rx="18" ry="4" fill="#f9d8e7" stroke="#b84b76" stroke-width="3"/>
    <path d="M23 23c-2-4 2-6 0-10M31 23c-2-4 2-6 0-10M38 24c-1-3 2-5 0-8" stroke="#f090b5" stroke-width="3"/>
  </svg>`,

  kitchen: `<svg ${BASE_ATTRS}>
    <path d="M18 32a14 14 0 0 1 28 0v4H18z" fill="#c8e6c9" stroke="#4d8a59" stroke-width="3.5"/>
    <rect x="14" y="36" width="36" height="18" rx="6" fill="#fffaf2" stroke="#4d8a59" stroke-width="3.5"/>
    <circle cx="24" cy="45" r="3" fill="#ff9ebb"/>
    <circle cx="32" cy="45" r="3" fill="#ffe074"/>
    <circle cx="40" cy="45" r="3" fill="#9ce0ff"/>
    <path d="M24 14c-1-3 2-4 0-7M36 14c-1-3 2-4 0-7" stroke="#85c492" stroke-width="3"/>
  </svg>`,

  classroom: `<svg ${BASE_ATTRS}>
    <rect x="10" y="16" width="44" height="30" rx="6" fill="#e3f2fd" stroke="#4578a8" stroke-width="3.5"/>
    <path d="M16 46v8M48 46v8" stroke="#4578a8" stroke-width="4"/>
    <path d="M22 33l5-10 5 10M24 30h6" stroke="#ec407a" stroke-width="3.5"/>
    <circle cx="42" cy="28" r="5" fill="#ffd966" stroke="#b87e00" stroke-width="2.5"/>
    <path d="M18 40h28" stroke="#90caf9" stroke-width="3"/>
  </svg>`,

  living: `<svg ${BASE_ATTRS}>
    <rect x="9" y="16" width="46" height="30" rx="8" fill="#ede7f6" stroke="#7c5aa8" stroke-width="3.5"/>
    <rect x="15" y="22" width="34" height="18" rx="4" fill="#d1c4e9" stroke="#7c5aa8" stroke-width="2.5"/>
    <path d="M28 26l10 5-10 5z" fill="#ff8fb8" stroke="#ad3b67" stroke-width="2.2"/>
    <path d="M22 50h20M32 46v4" stroke="#7c5aa8" stroke-width="4"/>
  </svg>`,

  greenhouse: `<svg ${BASE_ATTRS}>
    <path d="M12 52V30a20 20 0 0 1 40 0v22z" fill="#e8f8ee" stroke="#4d8a59" stroke-width="3.5"/>
    <path d="M32 10v42M12 34h40" stroke="#9bd9a8" stroke-width="3"/>
    <path d="M32 48V32M32 40c-6-2-9-6-9-10 5 0 8 3 9 10zM32 36c6-2 9-6 9-10-5 0-8 3-9 10z" fill="#77cf89" stroke="#3c7a49" stroke-width="2.5"/>
  </svg>`,

  pet_patio: `<svg ${BASE_ATTRS}>
    <circle cx="32" cy="40" r="11" fill="#ffd99c" stroke="#b87e30" stroke-width="3.5"/>
    <circle cx="19" cy="28" r="5.5" fill="#ffd99c" stroke="#b87e30" stroke-width="3"/>
    <circle cx="28" cy="20" r="5.5" fill="#ffd99c" stroke="#b87e30" stroke-width="3"/>
    <circle cx="39" cy="20" r="5.5" fill="#ffd99c" stroke="#b87e30" stroke-width="3"/>
    <circle cx="46" cy="29" r="5.5" fill="#ffd99c" stroke="#b87e30" stroke-width="3"/>
  </svg>`,

  ballroom: `<svg ${BASE_ATTRS}>
    <path d="M12 52h40v4H12z" fill="#f0c869" stroke="#9f6d00" stroke-width="3"/>
    <path d="M22 24h20l6 28H16z" fill="#ff9ec4" stroke="#b83260" stroke-width="3.2"/>
    <path d="M26 24c0-6 3-10 6-10s6 4 6 10" fill="#ffe066" stroke="#9f6d00" stroke-width="2.5"/>
    <path d="M14 14l2 4 4 2-4 2-2 4-2-4-4-2 4-2zM48 16l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#ffe066"/>
  </svg>`,

  crown: `<svg ${BASE_ATTRS}>
    <path d="M10 46L6 20l16 12 10-18 10 18 16-12-4 26z" fill="#ffd966" stroke="#b37800" stroke-width="3.5"/>
    <rect x="10" y="46" width="44" height="7" rx="3.5" fill="#ffca28" stroke="#b37800" stroke-width="3"/>
    <circle cx="22" cy="40" r="3" fill="#ff6b9d"/>
    <circle cx="32" cy="36" r="3.5" fill="#ffffff"/>
    <circle cx="42" cy="40" r="3" fill="#7cc7f8"/>
  </svg>`,

  heart: `<svg ${BASE_ATTRS}>
    <path d="M32 54C14 42 8 31 8 22c0-8 6-13 13-13 5 0 9 3 11 7 2-4 6-7 11-7 7 0 13 5 13 13 0 9-6 20-24 32z" fill="#ff6f9c" stroke="#b83260" stroke-width="3.5"/>
    <path d="M18 22c0-3 2-5 5-5" stroke="#ffd6e7" stroke-width="3.5"/>
  </svg>`,

  sparkle: `<svg ${BASE_ATTRS}>
    <path d="M32 8l6 18 18 6-18 6-6 18-6-18-18-6 18-6z" fill="#ffe174" stroke="#c48a00" stroke-width="3"/>
    <circle cx="50" cy="16" r="4" fill="#ff9ec4"/>
  </svg>`,

  tiara: `<svg ${BASE_ATTRS}>
    <path d="M10 44c8-2 36-2 44 0l-4-16-10 8-8-18-8 18-10-8z" fill="#ffe066" stroke="#b37800" stroke-width="3.5"/>
    <circle cx="32" cy="32" r="4" fill="#ff6b9d"/>
    <circle cx="20" cy="38" r="2.5" fill="#ffffff"/>
    <circle cx="44" cy="38" r="2.5" fill="#ffffff"/>
  </svg>`,

  bow: `<svg ${BASE_ATTRS}>
    <path d="M32 32C22 18 8 18 8 32s14 14 24 0z" fill="#ff8fb8" stroke="#ad3b67" stroke-width="3.5"/>
    <path d="M32 32c10-14 24-14 24 0s-14 14-24 0z" fill="#ff8fb8" stroke="#ad3b67" stroke-width="3.5"/>
    <circle cx="32" cy="32" r="7" fill="#ffd6e7" stroke="#ad3b67" stroke-width="3.5"/>
  </svg>`,

  fairy_wings: `<svg ${BASE_ATTRS}>
    <path d="M30 32C18 10 6 12 8 28c1 9 10 12 22 6z" fill="#c9f4ff" stroke="#4f8fae" stroke-width="3"/>
    <path d="M34 32c12-22 24-20 22-4-1 9-10 12-22 6z" fill="#f7d6ff" stroke="#8b5aa8" stroke-width="3"/>
    <path d="M29 36c-9 4-15 12-10 18 4 4 10-1 13-12z" fill="#e2f7ff" stroke="#4f8fae" stroke-width="3"/>
    <path d="M35 36c9 4 15 12 10 18-4 4-10-1-13-12z" fill="#fbe2ff" stroke="#8b5aa8" stroke-width="3"/>
    <ellipse cx="32" cy="34" rx="4" ry="10" fill="#ffe082" stroke="#b37800" stroke-width="2.5"/>
  </svg>`,

  flower_crown: `<svg ${BASE_ATTRS}>
    <path d="M10 38c6 12 38 12 44 0" stroke="#6ec47e" stroke-width="5"/>
    <circle cx="18" cy="32" r="7" fill="#ff9ec4" stroke="#b83b6a" stroke-width="2.5"/>
    <circle cx="32" cy="24" r="8" fill="#ffd966" stroke="#b37800" stroke-width="2.5"/>
    <circle cx="46" cy="32" r="7" fill="#d7b5f7" stroke="#7c52a8" stroke-width="2.5"/>
    <circle cx="18" cy="32" r="2.5" fill="#fff59d"/>
    <circle cx="32" cy="24" r="2.8" fill="#ffffff"/>
    <circle cx="46" cy="32" r="2.5" fill="#fff59d"/>
  </svg>`,

  sparkly_wand: `<svg ${BASE_ATTRS}>
    <path d="M14 52L40 26" stroke="#e2a8c2" stroke-width="6"/>
    <path d="M14 52L40 26" stroke="#ffffff" stroke-width="2.5"/>
    <path d="M44 10l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#ffe066" stroke="#b37800" stroke-width="2.8"/>
    <circle cx="24" cy="22" r="3" fill="#ff8fb8"/>
    <circle cx="50" cy="40" r="3" fill="#8fd5ff"/>
  </svg>`,

  tea_cup: `<svg ${BASE_ATTRS}>
    <path d="M14 26h28v10a14 14 0 0 1-28 0z" fill="#fff0f6" stroke="#b84b76" stroke-width="3.5"/>
    <path d="M42 28h5a5.5 5.5 0 0 1 0 11h-6" stroke="#b84b76" stroke-width="3.5"/>
    <ellipse cx="28" cy="26" rx="14" ry="4" fill="#d8a57c" stroke="#b84b76" stroke-width="2.5"/>
    <ellipse cx="28" cy="51" rx="17" ry="4" fill="#ffd6e7" stroke="#b84b76" stroke-width="3"/>
    <path d="M24 18c-1-3 2-5 0-8M33 18c-1-3 2-5 0-8" stroke="#f090b5" stroke-width="2.8"/>
  </svg>`,

  cucumber_sandwich: `<svg ${BASE_ATTRS}>
    <path d="M12 46L32 18l20 28z" fill="#fff0cf" stroke="#b5834b" stroke-width="3.5"/>
    <path d="M16 40h32" stroke="#6ec47e" stroke-width="5"/>
    <path d="M14 46h36" stroke="#f2cf94" stroke-width="4"/>
    <circle cx="25" cy="34" r="3" fill="#9de8a8"/>
    <circle cx="38" cy="34" r="3" fill="#9de8a8"/>
  </svg>`,

  cupcake: `<svg ${BASE_ATTRS}>
    <path d="M18 36h28l-4 18H22z" fill="#f7c99f" stroke="#a66f3e" stroke-width="3.5"/>
    <path d="M14 36c0-10 8-14 18-14s18 4 18 14z" fill="#ff9ec4" stroke="#b83b6a" stroke-width="3.5"/>
    <circle cx="32" cy="17" r="5" fill="#ff527a" stroke="#a32245" stroke-width="2.5"/>
    <circle cx="23" cy="31" r="2.2" fill="#ffe174"/>
    <circle cx="39" cy="30" r="2.2" fill="#9ce0ff"/>
  </svg>`,

  macaron: `<svg ${BASE_ATTRS}>
    <rect x="12" y="18" width="40" height="12" rx="6" fill="#d7b5f7" stroke="#7c52a8" stroke-width="3.5"/>
    <rect x="14" y="29" width="36" height="8" rx="4" fill="#fff8fb" stroke="#c89fd8" stroke-width="2.5"/>
    <rect x="12" y="36" width="40" height="12" rx="6" fill="#d7b5f7" stroke="#7c52a8" stroke-width="3.5"/>
  </svg>`,

  strawberry: `<svg ${BASE_ATTRS}>
    <path d="M32 54C16 44 14 28 20 20c4-5 20-5 24 0 6 8 4 24-12 34z" fill="#ff6685" stroke="#a82c48" stroke-width="3.5"/>
    <path d="M22 18c4 4 10 2 10 2s6 2 10-2c-4-6-16-6-20 0z" fill="#77cf7e" stroke="#3c7a42" stroke-width="2.5"/>
    <circle cx="26" cy="31" r="1.8" fill="#ffe184"/>
    <circle cx="38" cy="31" r="1.8" fill="#ffe184"/>
    <circle cx="32" cy="40" r="1.8" fill="#ffe184"/>
  </svg>`,

  puppy: `<svg ${BASE_ATTRS}>
    <ellipse cx="16" cy="30" rx="7" ry="12" fill="#d6a66e" stroke="#8a5f32" stroke-width="3"/>
    <ellipse cx="48" cy="30" rx="7" ry="12" fill="#d6a66e" stroke="#8a5f32" stroke-width="3"/>
    <circle cx="32" cy="34" r="17" fill="#f3cfa0" stroke="#8a5f32" stroke-width="3.5"/>
    <circle cx="26" cy="31" r="2.8" fill="#3e2723"/>
    <circle cx="38" cy="31" r="2.8" fill="#3e2723"/>
    <ellipse cx="32" cy="39" rx="4.5" ry="3.2" fill="#4e342e"/>
    <path d="M28 44c2 2 6 2 8 0" stroke="#8a5f32" stroke-width="2.5"/>
  </svg>`,

  kitten: `<svg ${BASE_ATTRS}>
    <path d="M16 28l2-14 11 9zM48 28l-2-14-11 9z" fill="#fce4ec" stroke="#b06a82" stroke-width="3"/>
    <circle cx="32" cy="36" r="17" fill="#fff0f4" stroke="#b06a82" stroke-width="3.5"/>
    <circle cx="25" cy="33" r="2.8" fill="#3e2723"/>
    <circle cx="39" cy="33" r="2.8" fill="#3e2723"/>
    <path d="M29 39h6l-3 3z" fill="#f48fb1"/>
    <path d="M12 37h9M43 37h9M13 42l8-1M51 42l-8-1" stroke="#b06a82" stroke-width="2.2"/>
  </svg>`,

  bunny: `<svg ${BASE_ATTRS}>
    <ellipse cx="24" cy="18" rx="6" ry="13" fill="#e6cbb6" stroke="#8a624a" stroke-width="3"/>
    <ellipse cx="40" cy="18" rx="6" ry="13" fill="#e6cbb6" stroke="#8a624a" stroke-width="3"/>
    <ellipse cx="24" cy="18" rx="3" ry="8" fill="#f8bbd0"/>
    <ellipse cx="40" cy="18" rx="3" ry="8" fill="#f8bbd0"/>
    <circle cx="32" cy="38" r="16" fill="#eed7c5" stroke="#8a624a" stroke-width="3.5"/>
    <circle cx="26" cy="35" r="2.8" fill="#3e2723"/>
    <circle cx="38" cy="35" r="2.8" fill="#3e2723"/>
    <ellipse cx="32" cy="42" rx="3.5" ry="2.4" fill="#f48fb1"/>
    <circle cx="21" cy="41" r="3" fill="#ff9ec4" opacity="0.55"/>
    <circle cx="43" cy="41" r="3" fill="#ff9ec4" opacity="0.55"/>
  </svg>`,

  sound_on: `<svg ${BASE_ATTRS}>
    <path d="M14 26h10l12-10v32L24 38H14z" fill="#ffe174" stroke="#8c5a00" stroke-width="3.5"/>
    <path d="M44 22c4 4 4 16 0 20M51 16c7 8 7 24 0 32" stroke="#ec407a" stroke-width="3.5"/>
  </svg>`,

  sound_off: `<svg ${BASE_ATTRS}>
    <path d="M14 26h10l12-10v32L24 38H14z" fill="#e0d6df" stroke="#7d6478" stroke-width="3.5"/>
    <path d="M43 24l12 16M55 24L43 40" stroke="#c8547a" stroke-width="4"/>
  </svg>`,

  lock: `<svg ${BASE_ATTRS}>
    <path d="M21 28v-6a11 11 0 0 1 22 0v6" stroke="#7c5aa8" stroke-width="4"/>
    <rect x="14" y="28" width="36" height="24" rx="7" fill="#efe3ff" stroke="#7c5aa8" stroke-width="3.5"/>
    <circle cx="32" cy="39" r="3.5" fill="#7c5aa8"/>
    <path d="M32 42v4" stroke="#7c5aa8" stroke-width="3.5"/>
  </svg>`,

  back: `<svg ${BASE_ATTRS}>
    <path d="M38 14L20 32l18 18" stroke="#b84b76" stroke-width="5.5"/>
    <path d="M22 32h26" stroke="#b84b76" stroke-width="5.5"/>
  </svg>`,

  cloud: `<svg ${BASE_ATTRS}>
    <path d="M18 46h28a10 10 0 0 0 1-20 14 14 0 0 0-27-3 9 9 0 0 0-2 23z" fill="#e3f2fd" stroke="#4f8fae" stroke-width="3.5"/>
    <path d="M32 39V27M26 32l6-6 6 6" stroke="#4f8fae" stroke-width="3.2"/>
  </svg>`,

  friends: `<svg ${BASE_ATTRS}>
    <circle cx="24" cy="24" r="9" fill="#ffd6e7" stroke="#ad3b67" stroke-width="3"/>
    <circle cx="42" cy="26" r="8" fill="#d7f3ff" stroke="#4a80a8" stroke-width="3"/>
    <path d="M11 50c0-9 6-15 13-15s13 6 13 15z" fill="#ff9ec4" stroke="#ad3b67" stroke-width="3"/>
    <path d="M32 50c1-7 5-12 10-12 6 0 11 5 11 12z" fill="#8fd5ff" stroke="#4a80a8" stroke-width="3"/>
  </svg>`,

  download: `<svg ${BASE_ATTRS}>
    <path d="M32 12v28M21 29l11 11 11-11" stroke="#ad3b67" stroke-width="4.5"/>
    <path d="M14 48h36" stroke="#ad3b67" stroke-width="4.5"/>
  </svg>`,

  close: `<svg ${BASE_ATTRS}>
    <path d="M18 18l28 28M46 18L18 46" stroke="#b84b76" stroke-width="5.5"/>
  </svg>`,

  berries: `<svg ${BASE_ATTRS}>
    <circle cx="24" cy="38" r="10" fill="#ff5f87" stroke="#a62c4e" stroke-width="3"/>
    <circle cx="40" cy="40" r="10" fill="#c77dff" stroke="#6c39a3" stroke-width="3"/>
    <circle cx="32" cy="27" r="9" fill="#ff85a8" stroke="#a62c4e" stroke-width="3"/>
    <path d="M28 18c2-4 6-6 10-4M32 18c-3-4-8-5-11-2" stroke="#5eb86c" stroke-width="3.5"/>
  </svg>`,

  cream: `<svg ${BASE_ATTRS}>
    <path d="M14 44c0-10 8-14 18-14s18 4 18 14c0 6-6 8-18 8s-18-2-18-8z" fill="#fffaf5" stroke="#c89bb0" stroke-width="3.2"/>
    <path d="M20 32c0-7 6-11 12-11s12 4 12 11" fill="#fff2f6" stroke="#c89bb0" stroke-width="3"/>
    <path d="M28 21c0-6 5-9 8-10-1 4 2 7 2 10" fill="#fffaf5" stroke="#c89bb0" stroke-width="3"/>
  </svg>`,

  chocolate_chips: `<svg ${BASE_ATTRS}>
    <path d="M22 46c-8 0-10-8-4-16l4-6 4 6c6 8 4 16-4 16z" fill="#9c634a" stroke="#593221" stroke-width="3"/>
    <path d="M40 48c-8 0-10-8-4-16l4-7 4 7c6 8 4 16-4 16z" fill="#824d36" stroke="#4f2a1b" stroke-width="3"/>
    <path d="M32 34c-6 0-8-6-3-12l3-5 3 5c5 6 3 12-3 12z" fill="#b07458" stroke="#593221" stroke-width="2.5"/>
  </svg>`,

  honey: `<svg ${BASE_ATTRS}>
    <rect x="16" y="24" width="32" height="28" rx="12" fill="#ffd154" stroke="#b37800" stroke-width="3.2"/>
    <path d="M18 24c0-5 6-8 14-8s14 3 14 8" fill="#ffe58c" stroke="#b37800" stroke-width="3"/>
    <path d="M22 28c0 6 4 8 4 12s4 2 4-3 5-3 5-9" fill="#ffb82e" opacity="0.7"/>
  </svg>`,

  sprinkles: `<svg ${BASE_ATTRS}>
    <rect x="16" y="20" width="12" height="6" rx="3" fill="#ff7eb3" transform="rotate(-24 22 23)"/>
    <rect x="34" y="16" width="12" height="6" rx="3" fill="#7bd8ff" transform="rotate(28 40 19)"/>
    <rect x="26" y="32" width="14" height="6" rx="3" fill="#ffe066" transform="rotate(-12 33 35)"/>
    <rect x="14" y="42" width="12" height="6" rx="3" fill="#98e6a0" transform="rotate(30 20 45)"/>
    <rect x="38" y="40" width="12" height="6" rx="3" fill="#c9a0ff" transform="rotate(-32 44 43)"/>
  </svg>`,

  rainbow_frosting: `<svg ${BASE_ATTRS}>
    <path d="M12 44c0-14 9-24 20-24s20 10 20 24" stroke="#ff8fb8" stroke-width="7"/>
    <path d="M19 44c0-9 6-17 13-17s13 8 13 17" stroke="#ffe066" stroke-width="6"/>
    <path d="M26 44c0-5 3-10 6-10s6 5 6 10" stroke="#8fd5ff" stroke-width="5"/>
  </svg>`,

  teacup: `<svg ${BASE_ATTRS}>
    <path d="M14 26h28v10a14 14 0 0 1-28 0z" fill="#e1f5e8" stroke="#4d8a59" stroke-width="3.5"/>
    <path d="M42 28h5a5.5 5.5 0 0 1 0 11h-6" stroke="#4d8a59" stroke-width="3.5"/>
    <ellipse cx="28" cy="50" rx="16" ry="4" fill="#c8ebd4" stroke="#4d8a59" stroke-width="3"/>
  </svg>`,

  bake_mix: `<svg ${BASE_ATTRS}>
    <path d="M10 34h44c0 13-10 20-22 20S10 47 10 34z" fill="#ffb8d5" stroke="#ad3b67" stroke-width="3.5"/>
    <path d="M36 12l-8 22" stroke="#b37800" stroke-width="4.5"/>
    <path d="M20 16l2.5 5 5 2.5-5 2.5-2.5 5-2.5-5-5-2.5 5-2.5z" fill="#ffe066"/>
    <circle cx="46" cy="20" r="4" fill="#8fd5ff"/>
  </svg>`,

  sticker_star: `<svg ${BASE_ATTRS}>
    <path d="M32 8l7 16 17 2-13 12 3 17-14-8-14 8 3-17L8 26l17-2z" fill="#ffe066" stroke="#b37800" stroke-width="3.5"/>
    <circle cx="27" cy="31" r="2.2" fill="#5e3a00"/>
    <circle cx="37" cy="31" r="2.2" fill="#5e3a00"/>
    <path d="M28 37c2 2 6 2 8 0" stroke="#b37800" stroke-width="2.2"/>
  </svg>`,

  puzzle_eye: `<svg ${BASE_ATTRS}>
    <path d="M8 32s9-16 24-16 24 16 24 16-9 16-24 16S8 32 8 32z" fill="#e8f3ff" stroke="#4578a8" stroke-width="3.5"/>
    <circle cx="32" cy="32" r="8" fill="#6faee8" stroke="#355f87" stroke-width="3"/>
    <circle cx="35" cy="29" r="2.5" fill="#ffffff"/>
  </svg>`,

  palette: `<svg ${BASE_ATTRS}>
    <path d="M32 10c14 0 24 9 24 20 0 8-6 12-12 12h-5c-3 0-4 2-4 5 0 4-3 7-7 7-12 0-20-10-20-22C8 19 19 10 32 10z" fill="#fff3e6" stroke="#b84b76" stroke-width="3.2"/>
    <circle cx="21" cy="26" r="4.5" fill="#ff8fb8"/>
    <circle cx="32" cy="20" r="4.5" fill="#ffe066"/>
    <circle cx="43" cy="26" r="4.5" fill="#8fd5ff"/>
    <circle cx="20" cy="39" r="4.5" fill="#98e09e"/>
  </svg>`,

  blocks_123: `<svg ${BASE_ATTRS}>
    <rect x="10" y="30" width="22" height="22" rx="5" fill="#ffd6e7" stroke="#ad3b67" stroke-width="3"/>
    <rect x="32" y="30" width="22" height="22" rx="5" fill="#d7f0ff" stroke="#4578a8" stroke-width="3"/>
    <rect x="21" y="10" width="22" height="22" rx="5" fill="#fff0b8" stroke="#b37800" stroke-width="3"/>
    <text x="32" y="26" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="14" font-weight="700" fill="#8c5a00">1</text>
    <text x="21" y="46" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="14" font-weight="700" fill="#ad3b67">2</text>
    <text x="43" y="46" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="14" font-weight="700" fill="#355f87">3</text>
  </svg>`,

  berry_cupcake: `<svg ${BASE_ATTRS}>
    <path d="M18 36h28l-4 18H22z" fill="#f7c99f" stroke="#a66f3e" stroke-width="3.2"/>
    <path d="M14 36c0-10 8-14 18-14s18 4 18 14z" fill="#ff9ec4" stroke="#b83b6a" stroke-width="3.2"/>
    <circle cx="32" cy="18" r="5" fill="#ff4d79"/>
  </svg>`,
  macaron_tower: `<svg ${BASE_ATTRS}>
    <rect x="12" y="38" width="40" height="12" rx="6" fill="#d7b5f7" stroke="#7c52a8" stroke-width="3"/>
    <rect x="17" y="25" width="30" height="11" rx="5.5" fill="#ffb8d5" stroke="#ad3b67" stroke-width="3"/>
    <rect x="22" y="13" width="20" height="10" rx="5" fill="#a8e8c8" stroke="#458a66" stroke-width="3"/>
  </svg>`,
  strawberry_shortcake: `<svg ${BASE_ATTRS}>
    <path d="M12 36l20-16 20 16v16H12z" fill="#fff6ee" stroke="#c98096" stroke-width="3.2"/>
    <path d="M12 42h40" stroke="#ff6f91" stroke-width="5"/>
    <circle cx="32" cy="16" r="6" fill="#ff4d79" stroke="#a62c4e" stroke-width="2.5"/>
  </svg>`,
  star_cookie: `<svg ${BASE_ATTRS}>
    <path d="M32 10l6 15 16 2-12 11 3 16-13-7-13 7 3-16L10 27l16-2z" fill="#ffe07d" stroke="#b87e30" stroke-width="3.2"/>
    <circle cx="28" cy="30" r="2.2" fill="#7d4a2f"/>
    <circle cx="37" cy="34" r="2.2" fill="#7d4a2f"/>
    <circle cx="30" cy="40" r="2.2" fill="#7d4a2f"/>
  </svg>`,
  frosted_donut: `<svg ${BASE_ATTRS}>
    <circle cx="32" cy="32" r="20" fill="#f7c99f" stroke="#a66f3e" stroke-width="3.2"/>
    <path d="M13 30c4-14 34-14 38 0-3 6-8 2-12 7s-8-1-12 3-10-4-14-10z" fill="#ff96c5"/>
    <circle cx="32" cy="32" r="7" fill="#fff6fa" stroke="#a66f3e" stroke-width="2.8"/>
  </svg>`,
  honey_pancake: `<svg ${BASE_ATTRS}>
    <ellipse cx="32" cy="46" rx="22" ry="6" fill="#f2bd74" stroke="#a66f3e" stroke-width="3"/>
    <ellipse cx="32" cy="36" rx="20" ry="6" fill="#f7c982" stroke="#a66f3e" stroke-width="3"/>
    <ellipse cx="32" cy="26" rx="18" ry="6" fill="#ffcf56" stroke="#b37800" stroke-width="3"/>
    <rect x="27" y="18" width="10" height="7" rx="2" fill="#fff6b8" stroke="#b37800" stroke-width="2"/>
  </svg>`,
  ch_pokemon: `<svg ${BASE_ATTRS}>
    <circle cx="32" cy="32" r="22" fill="#fff6fa" stroke="#ad3b67" stroke-width="3.5"/>
    <path d="M10 32a22 22 0 0 1 44 0z" fill="#ff8fb8" stroke="#ad3b67" stroke-width="3"/>
    <line x1="10" y1="32" x2="54" y2="32" stroke="#ad3b67" stroke-width="3.5"/>
    <circle cx="32" cy="32" r="8" fill="#ffe066" stroke="#ad3b67" stroke-width="3.5"/>
    <circle cx="32" cy="32" r="3" fill="#ffffff"/>
  </svg>`,
  ch_paw: `<svg ${BASE_ATTRS}>
    <ellipse cx="32" cy="40" rx="14" ry="11" fill="#8fd5ff" stroke="#355f87" stroke-width="3.2"/>
    <circle cx="17" cy="26" r="6" fill="#ffe074" stroke="#8c5a00" stroke-width="2.8"/>
    <circle cx="27" cy="18" r="6" fill="#ff9ec4" stroke="#ad3b67" stroke-width="2.8"/>
    <circle cx="39" cy="18" r="6" fill="#9de8bd" stroke="#3c7a4e" stroke-width="2.8"/>
    <circle cx="48" cy="27" r="6" fill="#d7b5f7" stroke="#6c39a3" stroke-width="2.8"/>
  </svg>`,
  ch_animals: `<svg ${BASE_ATTRS}>
    <ellipse cx="22" cy="17" rx="5.5" ry="11" fill="#eed7c5" stroke="#8a624a" stroke-width="2.8"/>
    <ellipse cx="42" cy="17" rx="5.5" ry="11" fill="#eed7c5" stroke="#8a624a" stroke-width="2.8"/>
    <circle cx="32" cy="36" r="17" fill="#fff0e6" stroke="#8a624a" stroke-width="3.2"/>
    <circle cx="25.5" cy="33" r="2.6" fill="#3e2723"/>
    <circle cx="38.5" cy="33" r="2.6" fill="#3e2723"/>
    <ellipse cx="32" cy="40" rx="4" ry="2.8" fill="#ff9ec4"/>
  </svg>`,
  ch_royal: `<svg ${BASE_ATTRS}>
    <path d="M12 46L8 20l14 10 10-16 10 16 14-10-4 26z" fill="#ffe066" stroke="#b37800" stroke-width="3.2"/>
    <rect x="12" y="45" width="40" height="7" rx="3.5" fill="#d7b5f7" stroke="#7c52a8" stroke-width="3"/>
    <circle cx="32" cy="36" r="4.5" fill="#ff7aa8"/>
  </svg>`,
  applause: `<svg ${BASE_ATTRS}>
    <path d="M32 52C16 40 12 28 18 20c5-6 12-4 14 2 2-6 9-8 14-2 6 8 2 20-14 32z" fill="#ff7aa8" stroke="#ad3b67" stroke-width="3.2"/>
    <path d="M12 12l2.5 5 5 2.5-5 2.5-2.5 5-2.5-5-5-2.5 5-2.5z" fill="#ffe066"/>
    <path d="M52 10l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#8fd5ff"/>
  </svg>`,
  next_show: `<svg ${BASE_ATTRS}>
    <path d="M16 16l22 16-22 16z" fill="#d7b5f7" stroke="#6c39a3" stroke-width="3.2"/>
    <path d="M36 16l16 16-16 16z" fill="#ff9ec4" stroke="#ad3b67" stroke-width="3.2"/>
  </svg>`,

  art_room: `<svg ${BASE_ATTRS}>
    <path d="M22 54l10-36 10 36" stroke="#b37c52" stroke-width="4.5"/>
    <rect x="14" y="16" width="36" height="28" rx="4" fill="#fffaf0" stroke="#b37c52" stroke-width="3.5"/>
    <circle cx="25" cy="28" r="5" fill="#ff9ec4"/>
    <circle cx="38" cy="25" r="4.5" fill="#ffe066"/>
    <path d="M20 38c6-5 12-5 22-2" stroke="#8fd5ff" stroke-width="3.5"/>
  </svg>`,

  seed_tulip: `<svg ${BASE_ATTRS}>
    <path d="M32 54V32" stroke="#5eb86c" stroke-width="4"/>
    <path d="M32 45c-8-1-12-5-12-10 6 0 10 3 12 10zM32 42c8-1 12-5 12-10-6 0-10 3-12 10z" fill="#7cd988" stroke="#3c7a49" stroke-width="2.2"/>
    <path d="M20 26V14l6 6 6-8 6 8 6-6v12a12 12 0 0 1-24 0z" fill="#ff8fb8" stroke="#ad3b67" stroke-width="3"/>
  </svg>`,

  seed_daisy: `<svg ${BASE_ATTRS}>
    <path d="M32 54V34" stroke="#5eb86c" stroke-width="4"/>
    <circle cx="32" cy="14" r="6" fill="#fff9fc" stroke="#d49fb8" stroke-width="2.5"/>
    <circle cx="44" cy="22" r="6" fill="#fff9fc" stroke="#d49fb8" stroke-width="2.5"/>
    <circle cx="40" cy="34" r="6" fill="#fff9fc" stroke="#d49fb8" stroke-width="2.5"/>
    <circle cx="24" cy="34" r="6" fill="#fff9fc" stroke="#d49fb8" stroke-width="2.5"/>
    <circle cx="20" cy="22" r="6" fill="#fff9fc" stroke="#d49fb8" stroke-width="2.5"/>
    <circle cx="32" cy="25" r="8" fill="#ffe066" stroke="#b37800" stroke-width="2.8"/>
  </svg>`,

  seed_rose: `<svg ${BASE_ATTRS}>
    <path d="M32 54V34" stroke="#5eb86c" stroke-width="4"/>
    <path d="M32 45c-7-1-11-4-11-9 5 0 9 3 11 9z" fill="#7cd988" stroke="#3c7a49" stroke-width="2.2"/>
    <circle cx="32" cy="24" r="14" fill="#ff6b98" stroke="#a62c4e" stroke-width="3"/>
    <path d="M25 24c0-5 7-7 10-2 2 4-2 8-6 7-3-1-4-4-2-6" stroke="#ffd6e7" stroke-width="2.8"/>
  </svg>`,

  seed_sunflower: `<svg ${BASE_ATTRS}>
    <path d="M32 54V36" stroke="#5eb86c" stroke-width="4"/>
    <circle cx="32" cy="24" r="16" fill="#ffe066" stroke="#b87e00" stroke-width="3"/>
    <circle cx="32" cy="24" r="8.5" fill="#9c6340" stroke="#5e3a20" stroke-width="2.6"/>
  </svg>`,

  seed_strawberry: `<svg ${BASE_ATTRS}>
    <path d="M32 54C16 44 14 28 20 20c4-5 20-5 24 0 6 8 4 24-12 34z" fill="#ff6685" stroke="#a82c48" stroke-width="3.2"/>
    <path d="M22 18c4 4 10 2 10 2s6 2 10-2c-4-6-16-6-20 0z" fill="#77cf7e" stroke="#3c7a42" stroke-width="2.4"/>
    <circle cx="27" cy="32" r="2" fill="#ffe184"/>
    <circle cx="38" cy="32" r="2" fill="#ffe184"/>
  </svg>`,

  watering_can: `<svg ${BASE_ATTRS}>
    <rect x="18" y="28" width="24" height="20" rx="6" fill="#8fd5ff" stroke="#355f87" stroke-width="3.2"/>
    <path d="M18 32h-5a6 6 0 0 0 0 12h5" stroke="#355f87" stroke-width="3.2"/>
    <path d="M42 36l12-10" stroke="#355f87" stroke-width="4"/>
    <circle cx="55" cy="25" r="4" fill="#b8ebff" stroke="#355f87" stroke-width="2.5"/>
    <path d="M23 28v-5a7 7 0 0 1 14 0v5" stroke="#355f87" stroke-width="3.2"/>
  </svg>`,

  harvest_basket: `<svg ${BASE_ATTRS}>
    <path d="M12 32h40l-5 19H17z" fill="#f3c997" stroke="#996432" stroke-width="3.2"/>
    <path d="M20 32c0-14 24-14 24 0" stroke="#996432" stroke-width="3.5"/>
    <circle cx="25" cy="29" r="5" fill="#ff8fb8"/>
    <circle cx="35" cy="27" r="5" fill="#ffe066"/>
    <circle cx="42" cy="30" r="4.5" fill="#9de8bd"/>
  </svg>`,

  fetch_ball: `<svg ${BASE_ATTRS}>
    <circle cx="32" cy="32" r="21" fill="#ff9ec4" stroke="#ad3b67" stroke-width="3.5"/>
    <path d="M15 22c10 6 24 6 34 0M15 42c10-6 24-6 34 0" stroke="#ffe066" stroke-width="4"/>
    <circle cx="24" cy="20" r="3" fill="#ffffff" opacity="0.7"/>
  </svg>`,

  bubble_wand: `<svg ${BASE_ATTRS}>
    <path d="M18 52l18-22" stroke="#b482e0" stroke-width="5"/>
    <circle cx="41" cy="23" r="10" fill="#d7f3ff" stroke="#b482e0" stroke-width="3.5"/>
    <circle cx="18" cy="22" r="6" fill="#d7f3ff" stroke="#7cc7f8" stroke-width="2.5"/>
    <circle cx="26" cy="12" r="4" fill="#ffe6f6" stroke="#ff9ec4" stroke-width="2"/>
  </svg>`,

  brush_pet: `<svg ${BASE_ATTRS}>
    <rect x="24" y="34" width="16" height="20" rx="8" fill="#ffb8d5" stroke="#ad3b67" stroke-width="3"/>
    <ellipse cx="32" cy="22" rx="14" ry="11" fill="#ffd6e7" stroke="#ad3b67" stroke-width="3"/>
    <path d="M24 18h16M22 23h20M25 27h14" stroke="#ad3b67" stroke-width="2.2"/>
  </svg>`,

  rest_bed: `<svg ${BASE_ATTRS}>
    <ellipse cx="32" cy="38" rx="24" ry="14" fill="#ffe0a3" stroke="#b37800" stroke-width="3.5"/>
    <ellipse cx="32" cy="36" rx="16" ry="8" fill="#fff7e6" stroke="#e0b868" stroke-width="2.5"/>
    <path d="M44 12h8l-8 8h8" stroke="#9c6ade" stroke-width="2.8"/>
  </svg>`,

  easel_focus: `<svg ${BASE_ATTRS}>
    <circle cx="29" cy="29" r="16" fill="#e3f2fd" stroke="#4578a8" stroke-width="3.8"/>
    <path d="M41 41l12 12" stroke="#4578a8" stroke-width="5"/>
    <circle cx="24" cy="24" r="4" fill="#ffffff"/>
  </svg>`,

  stamp_heart: `<svg ${BASE_ATTRS}>
    <path d="M32 52C15 40 10 29 10 22c0-7 5-11 11-11 5 0 9 3 11 7 2-4 6-7 11-7 6 0 11 4 11 11 0 7-5 18-22 30z" fill="#ff7aa8" stroke="#ad3b67" stroke-width="3"/>
  </svg>`,

  stamp_star: `<svg ${BASE_ATTRS}>
    <path d="M32 9l6.5 15.5 16.5 2-12.5 11.5 3.5 16.5L32 46l-14 8.5 3.5-16.5L9 26.5l16.5-2z" fill="#ffe066" stroke="#b37800" stroke-width="3"/>
  </svg>`,

  stamp_flower: `<svg ${BASE_ATTRS}>
    <circle cx="32" cy="18" r="8" fill="#ff9ec4" stroke="#b83b6a" stroke-width="2.5"/>
    <circle cx="45" cy="28" r="8" fill="#d7b5f7" stroke="#7c52a8" stroke-width="2.5"/>
    <circle cx="40" cy="43" r="8" fill="#8fd5ff" stroke="#3c78a8" stroke-width="2.5"/>
    <circle cx="24" cy="43" r="8" fill="#9de8bd" stroke="#3d8a4b" stroke-width="2.5"/>
    <circle cx="19" cy="28" r="8" fill="#ffba94" stroke="#b36224" stroke-width="2.5"/>
    <circle cx="32" cy="32" r="7.5" fill="#ffe066" stroke="#b37800" stroke-width="2.6"/>
  </svg>`,

  rainbow_brush: `<svg ${BASE_ATTRS}>
    <path d="M12 44c0-13 9-22 20-22s20 9 20 22" stroke="#ff7aa8" stroke-width="6"/>
    <path d="M18 44c0-9 6-16 14-16s14 7 14 16" stroke="#ffe066" stroke-width="5"/>
    <path d="M25 44c0-5 3-9 7-9s7 4 7 9" stroke="#8fd5ff" stroke-width="5"/>
  </svg>`,

  hang_art: `<svg ${BASE_ATTRS}>
    <rect x="12" y="18" width="40" height="32" rx="5" fill="#fffaf0" stroke="#b37c52" stroke-width="3.5"/>
    <path d="M24 18l8-8 8 8" stroke="#b37c52" stroke-width="3"/>
    <circle cx="32" cy="10" r="3" fill="#ffd966" stroke="#b37800" stroke-width="2"/>
    <path d="M22 40l8-10 7 8 5-6 6 8" stroke="#ff8fb8" stroke-width="3"/>
  </svg>`,

  clear_canvas: `<svg ${BASE_ATTRS}>
    <rect x="12" y="16" width="40" height="32" rx="6" fill="#fff8fc" stroke="#b84b76" stroke-width="3.2"/>
    <path d="M24 26l16 16M40 26L24 42" stroke="#ec407a" stroke-width="4"/>
  </svg>`,

  tea_transfer: `<svg ${BASE_ATTRS}>
    <path d="M12 30h24v8a12 12 0 0 1-24 0z" fill="#ffe6f0" stroke="#b84b76" stroke-width="3.2"/>
    <path d="M36 31h4a5 5 0 0 1 0 10h-5" stroke="#b84b76" stroke-width="3"/>
    <path d="M38 18h14l-5-5M52 18l-5 5" stroke="#ec407a" stroke-width="3.5"/>
    <ellipse cx="24" cy="49" rx="14" ry="3.5" fill="#f9d8e7" stroke="#b84b76" stroke-width="2.5"/>
  </svg>`,
});

export function getIconSvg(name, extraClass = '') {
  const raw = SVG_ICONS[name] || SVG_ICONS.sparkle;
  if (!extraClass) return raw;
  return raw.replace('<svg ', `<svg class="${extraClass}" `);
}

export function getPrincessBadgeSvg(princess) {
  const dress = princess?.dressColor || princess?.color || '#ff9ec4';
  const hair = princess?.hairColor || '#f5d061';
  const initial = (princess?.name || 'P').slice(0, 1).toUpperCase();
  return `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="32" r="28" fill="${dress}" stroke="#ffffff" stroke-width="3.5"/>
    <path d="M18 28c0-10 6-15 14-15s14 5 14 15v5H18z" fill="${hair}" opacity="0.92"/>
    <path d="M22 20l-2-7 6 4 6-7 6 7 6-4-2 7z" fill="#ffe066" stroke="#b37800" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="32" cy="33" r="10" fill="#ffe6d5"/>
    <circle cx="28.5" cy="32" r="1.6" fill="#4a312c"/>
    <circle cx="35.5" cy="32" r="1.6" fill="#4a312c"/>
    <path d="M29 37c2 2 4 2 6 0" stroke="#b84b76" stroke-width="2" stroke-linecap="round"/>
    <path d="M18 54c2-8 7-12 14-12s12 4 14 12" fill="${dress}" stroke="#ffffff" stroke-width="2.5"/>
    <text x="32" y="57" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="11" font-weight="700" fill="#4d2638">${initial}</text>
  </svg>`;
}

export function getBuddyBadgeSvg(charData) {
  if (!charData) return getIconSvg('sparkle');
  if (charData.kind === 'animal' && SVG_ICONS[charData.id]) {
    return SVG_ICONS[charData.id];
  }
  const body = charData.color || '#ffd6e7';
  const accent = charData.accent || '#ff8fb8';
  const isFloat = Boolean(charData.floating);
  const label = charData.kind === 'pokemon' ? `#${charData.dex}` : (charData.name || '').slice(0, 2).toUpperCase();
  return `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="32" r="27" fill="#fff7fa" stroke="${body}" stroke-width="4.5"/>
    <ellipse cx="22" cy="19" rx="5" ry="9" fill="${body}" stroke="#7a4c5e" stroke-width="2.2" transform="rotate(-18 22 19)"/>
    <ellipse cx="42" cy="19" rx="5" ry="9" fill="${body}" stroke="#7a4c5e" stroke-width="2.2" transform="rotate(18 42 19)"/>
    <circle cx="32" cy="33" r="14" fill="${body}" stroke="#7a4c5e" stroke-width="2.5"/>
    <circle cx="27" cy="31" r="2.2" fill="#3e2723"/>
    <circle cx="37" cy="31" r="2.2" fill="#3e2723"/>
    <circle cx="23" cy="36" r="2.6" fill="${accent}" opacity="0.75"/>
    <circle cx="41" cy="36" r="2.6" fill="${accent}" opacity="0.75"/>
    <path d="M29 37c1.8 1.8 4.2 1.8 6 0" stroke="#7a4c5e" stroke-width="2" stroke-linecap="round"/>
    ${isFloat ? '<path d="M12 16l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#ffe174"/>' : ''}
    <rect x="16" y="47" width="32" height="12" rx="6" fill="#ffffff" stroke="${accent}" stroke-width="1.8"/>
    <text x="32" y="56" text-anchor="middle" font-family="Nunito, sans-serif" font-size="8.5" font-weight="800" fill="#5e384b">${label}</text>
  </svg>`;
}
