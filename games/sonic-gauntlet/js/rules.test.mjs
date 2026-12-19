import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import './rules.js';

const Rules = globalThis.SonicGauntletRules;

test('8 playable heroes with double-halved HP; Chaos renamed; Rouge/Eggman/Super Sonic excluded', () => {
  assert.equal(Rules.HEROES.length, 8);
  const ids = new Set(Rules.HEROES.map((h) => h.id));
  assert.equal(ids.has('rouge'), false, 'Rouge must be a boss, not selectable hero');
  assert.equal(ids.has('eggman'), false, 'Eggman must be a boss, not selectable hero');
  assert.equal(ids.has('super_sonic'), false, 'Super Sonic must be Sonic emerald upgrade, not selectable hero');

  for (const hero of Rules.HEROES) {
    const absModel = path.resolve(process.cwd(), hero.modelUrl.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(absModel), `Missing GLB for ${hero.name}: ${absModel}`);
    assert.ok(hero.baseHp <= 56, `${hero.name} HP should reflect doubled 50% nerf (got ${hero.baseHp})`);
  }

  // Renamed Chaos Sonic -> Chaos
  assert.equal(Rules.ZONES[2].bossName, 'Chaos');
  assert.equal(Rules.ENEMY_TYPES.boss_chaos_sonic.name, 'Chaos');
  assert.equal(Rules.ENEMY_TYPES.boss_chaos_sonic_mega.name, 'Overcharged Chaos');

  // Verify old saved selectedHeroId='rouge' gracefully falls back to Sonic
  const migrated = Rules.normalizeMetaSave({ selectedHeroId: 'rouge' });
  assert.equal(migrated.selectedHeroId, 'sonic');

  // Verify Rouge & Eggman are Zone Bosses with valid GLB models
  assert.equal(Rules.ZONES[1].bossId, 'boss_rouge');
  assert.equal(Rules.ZONES[3].bossId, 'boss_eggman');
  assert.ok(Rules.ENEMY_TYPES.boss_rouge && Rules.ENEMY_TYPES.boss_eggman);
  assert.ok(fs.existsSync(path.resolve(process.cwd(), Rules.ENEMY_TYPES.boss_rouge.modelUrl.replace(/^\/+/, ''))));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), Rules.ENEMY_TYPES.boss_eggman.modelUrl.replace(/^\/+/, ''))));
});

test('Half-size seamless wrap-around arena (120x120m), zero chests/statues, rare value-1 rings, kill-only boss spawn', () => {
  assert.equal(Rules.ARENA_HALF_SIZE, 60);
  assert.equal(Rules.wrapCoord(65), -55);
  assert.equal(Rules.wrapCoord(-65), 55);
  assert.equal(Rules.wrapDelta(-58, 58), 4);
  assert.equal(Math.round(Rules.wrapDistance(58, 0, -58, 0)), 4);

  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'tails', 1, 777);
  assert.equal(run.layout.isOpenArena, true);
  assert.equal(run.layout.chests.length, 0, 'Chests must be completely removed');
  assert.equal(run.layout.props.length, 0, 'Big/Chao map statues must be removed');
  const initialRings = run.layout.pickups.filter((p) => p.kind === 'ring');
  assert.equal(initialRings.length, 14, 'Rings should be rare (14 initial across 120x120m)');
  assert.ok(initialRings.every((r) => r.value === 1), 'Every ring must give strictly 1');
  assert.equal(run.chaosEmeraldPickups.length, 0, 'Only Sonic gets Chaos Emeralds');

  // Walking past edge wraps seamlessly to the opposite side (step 0.05s x 4 = 0.20s within MAX_SIM_DT)
  run.player.x = 59.5;
  run.player.z = 0;
  for (let i = 0; i < 4; i++) {
    Rules.stepGauntletPure(run, 0.05, { moveX: 1, moveZ: 0 });
  }
  assert.ok(run.player.x < -50, `Expected wrap to negative edge, got ${run.player.x}`);

  // Even after 46s with 0 kills, boss must NOT spawn from timer — only from kill count!
  for (let i = 0; i < 920; i++) {
    run.player.hp = run.player.maxHp; // keep alive while testing timer removal
    run.ringScatterTimer = 0.5;
    run.player.contactDamageCooldown = 1;
    run.player.atkCooldown = 99;
    Rules.stepGauntletPure(run, 0.05, {});
  }
  run.ringScatterTimer = 0;
  assert.ok(run.zoneKills < run.layout.bossKillsTarget);
  assert.equal(run.bossSpawned, false, 'Boss must NEVER spawn from a timer fallback');

  // Reaching bossKillsTarget spawns Boss 1/5 (Mega Moto-Tank)
  run.zoneKills = run.layout.bossKillsTarget;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.bossSpawned, true);
  assert.ok(run.layout.enemies.some((e) => e.alive && e.isBoss && e.typeId === 'boss_gh_mototank'));

  // While boss is alive, regular enemy spawning MUST pause
  const aliveBefore = run.layout.enemies.filter((e) => e.alive && !e.isBoss).length;
  for (let i = 0; i < 120; i++) {
    run.player.hp = run.player.maxHp;
    run.player.contactDamageCooldown = 1;
    run.player.atkCooldown = 99;
    Rules.stepGauntletPure(run, 0.05, {});
  }
  const aliveAfter = run.layout.enemies.filter((e) => e.alive && !e.isBoss).length;
  assert.equal(aliveAfter, aliveBefore, 'Regular enemies must NOT spawn while a boss is alive');
});

test('Slow persistent leveling (~5 min per level) capped at Lv 99', () => {
  assert.equal(Rules.MAX_HERO_LEVEL, 99);
  const xpLv1 = Rules.xpRequiredForLevel(1);
  assert.ok(xpLv1 >= 3000, `Expected slow level-up threshold (>= 3000), got ${xpLv1}`);

  const meta = Rules.createDefaultMetaSave();
  meta.heroes.sonic.level = 99;
  meta.heroes.sonic.xp = 0;
  const normalized = Rules.normalizeMetaSave({ heroes: { sonic: { level: 150, xp: 99999 } } });
  assert.equal(normalized.heroes.sonic.level, 99, 'Level must be capped at 99');

  const res = Rules.awardHeroXpPure(meta, 'sonic', 50000);
  assert.equal(res.level, 99, 'Awarding huge XP at Lv 99 must not exceed cap');
  assert.equal(meta.heroes.sonic.level, 99, 'Meta hero level must stay capped at 99');
});

test('Recommended Levels [1,10,20,30,40,50,60,70] scale hits-to-KO cleanly and Enrage triggers after 5:00', () => {
  assert.deepEqual(Rules.RECOMMENDED_LEVELS, [1, 10, 20, 30, 40, 50, 60, 70]);
  for (let z = 1; z <= 8; z++) {
    const info = Rules.getZoneAndTierForStartIndex(z);
    assert.equal(info.recommendedLevel, Rules.RECOMMENDED_LEVELS[z - 1]);
  }

  // At Zone 5 (Rec. Lv 40), a hero at Lv 40 should survive ~3-5 hits; at Lv 20 (half) 1 hit is near/actual KO
  const meta = Rules.createDefaultMetaSave();
  meta.highestZoneCleared = 7;
  meta.heroes.sonic.level = 40;
  const runAtRec = Rules.createRunStatePure(meta, 'sonic', 5, 42);
  const recEnemy = runAtRec.layout.enemies.find((e) => !e.isBoss && !e.isElite && e.typeId === 'crabmeat');
  const hitsToKoRec = runAtRec.player.maxHp / (recEnemy ? recEnemy.dmg : 1);
  assert.ok(hitsToKoRec >= 2.6 && hitsToKoRec <= 6.5, `Expected Sonic at Rec. Lv 40 to tank ~3-5 hits, got ${hitsToKoRec.toFixed(2)}`);

  meta.heroes.sonic.level = 20;
  const runHalf = Rules.createRunStatePure(meta, 'sonic', 5, 42);
  const halfEnemy = runHalf.layout.enemies.find((e) => !e.isBoss && !e.isElite && e.typeId === 'crabmeat');
  const hitsToKoHalf = runHalf.player.maxHp / (halfEnemy ? halfEnemy.dmg : 1);
  assert.ok(hitsToKoHalf < 1.9, `Expected half-level Sonic (Lv 20) to be very fragile (< 2 hits), got ${hitsToKoHalf.toFixed(2)}`);

  // Enrage: no stacks before 300s, then +10% exponentially every 20s after 300s
  const baseDmg = recEnemy ? recEnemy.baseDmgZone : 10;
  runAtRec.zoneElapsedSec = 299;
  Rules.stepGauntletPure(runAtRec, 0.05, {});
  assert.equal(runAtRec.enrageStacks, 0, 'Enemies must not enrage before 5:00');

  runAtRec.zoneElapsedSec = 300.5;
  Rules.stepGauntletPure(runAtRec, 0.05, {});
  assert.equal(runAtRec.enrageStacks, 1, 'First enrage stack triggers right after 300s (5:00)');
  assert.ok(Math.abs(runAtRec.enrageMult - 1.1) < 0.01);
  assert.equal(runAtRec.events.some((ev) => ev.type === 'enrageTick'), true);
  if (recEnemy) {
    assert.ok(recEnemy.dmg > baseDmg, 'Enraged enemy damage must increase');
  }

  runAtRec.zoneElapsedSec = 321;
  Rules.stepGauntletPure(runAtRec, 0.05, {});
  assert.equal(runAtRec.enrageStacks, 2, 'Second enrage stack triggers after 320s');
  assert.ok(Math.abs(runAtRec.enrageMult - 1.21) < 0.01);
});

test('Gold Rings absorb 1 hit, unit collisions deal self-damage, and 1s scatter invuln works', () => {
  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'knuckles', 1, 555);
  const baseStats = Rules.getHeroEffectiveStatsPure('knuckles', 1, run);
  run.ringsHeld = 20;
  const boostedStats = Rules.getHeroEffectiveStatsPure('knuckles', 1, run);
  assert.equal(boostedStats.ringDmgBonusPct, 20);
  assert.ok(boostedStats.atkDmg > baseStats.atkDmg * 1.15, '20 held rings must grant ~+20% DMG');

  // Unit collision with enemy holding 20 rings -> absorbed, 0 HP lost, scatter invuln
  const hpBefore = run.player.hp;
  run.player.atkCooldown = 99;
  const e = run.layout.enemies[0];
  e.policy = 'chaser';
  e.x = run.player.x + 0.4;
  e.z = run.player.z;
  e.hp = 500;
  e.maxHp = 500;
  e.atkCooldown = 99; // even without enemy swing, collision itself damages!
  e.dmg = 18;
  Rules.stepGauntletPure(run, 0.05, {});

  assert.equal(run.player.hp, hpBefore, 'Held Gold Rings must absorb collision hit with 0 HP lost');
  assert.equal(run.ringsHeld, 0, 'All held rings must drop on collision');
  assert.ok(run.ringScatterTimer > 0.85, '1s ring scatter invulnerability must start');
  assert.ok(run.scatteredRings.length >= 8, 'Scattered ring explosion visuals must spawn');

  // After scatter invuln ends, raw collision deals self-damage
  run.ringScatterTimer = 0;
  run.player.contactDamageCooldown = 0;
  e.x = run.player.x + 0.4;
  e.z = run.player.z;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.ok(run.player.hp < hpBefore, 'Unit collision with enemy must deal self-damage when unshielded');
});

test('Super Sonic blocks boss spawn; Chaos Emeralds despawn during active boss; boss triggers rare upgrade', () => {
  const meta = Rules.createDefaultMetaSave();
  meta.highestZoneCleared = 1; // Unlock Zone 2 (Rouge)
  const run = Rules.createRunStatePure(meta, 'sonic', 2, 123);
  assert.equal(run.chaosEmeraldPickups.length, 7, 'Sonic must spawn 7 unique Chaos Emeralds');
  assert.equal(new Set(run.chaosEmeraldPickups.map((e) => e.colorHex)).size, 7);

  while (run.chaosEmeraldPickups.length > 0) {
    const em = run.chaosEmeraldPickups[0];
    run.player.x = em.x;
    run.player.z = em.z;
    Rules.stepGauntletPure(run, 0.05, {});
  }
  assert.equal(run.chaosEmeraldsCollected, 7);
  assert.ok(run.superSonicTimer >= 14.9);

  // While Super Sonic is active, reaching bossKillsTarget MUST NOT spawn the boss yet
  run.zoneKills = run.layout.bossKillsTarget;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.bossSpawned, false, 'Boss must NOT spawn while Super Sonic is active');

  // Continuous spawning still happens while Super Sonic is active & no boss has spawned
  const enemyCountBefore = run.layout.enemies.length;
  for (let i = 0; i < 60; i++) {
    run.player.atkCooldown = 99;
    Rules.stepGauntletPure(run, 0.05, {});
  }
  assert.ok(run.layout.enemies.length >= enemyCountBefore, 'Regular enemies continue spawning while boss is blocked by Super Sonic');

  // Expire Super Sonic -> 7 fresh Emeralds redisperse briefly, then Boss spawns & DESPAWNS all Emeralds
  run.superSonicTimer = 0.02;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.superSonicTimer, 0);
  assert.equal(run.bossSpawned, true, 'Once Super Sonic ends, ready boss spawns');
  assert.equal(run.chaosEmeraldPickups.length, 0, 'Chaos Emeralds must despawn while boss is alive');

  const firstBoss = run.layout.enemies.find((e) => e.typeId === 'boss_cp_crabtitan');
  assert.ok(firstBoss, 'Zone 2 Boss 1/5 Toxic Crab-Titan should spawn');
  firstBoss.hp = 1;
  firstBoss.x = run.player.x + 0.5;
  firstBoss.z = run.player.z;
  run.player.atkCooldown = 0;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(firstBoss.alive, false);
  assert.equal(run.layout.portalUnlocked, false, 'Portal stays locked after Boss 1/5 (unlocks after Boss 5/5!)');
  assert.equal(run.zoneBossesDefeated, 1);

  // After short explosion celebration delay, guaranteed boss rare upgrade modal triggers!
  let sawUpgrade = false;
  for (let i = 0; i < 30; i++) {
    Rules.stepGauntletPure(run, 0.05, {});
    if (run.status === 'upgrade') {
      sawUpgrade = true;
      break;
    }
  }
  assert.equal(sawUpgrade, true, 'Defeating Boss 1/5 must open rare upgrade modal');
  assert.equal(run.pendingUpgradeChoices.length, 3);
  assert.equal(run.events.some((ev) => ev.type === 'bossUpgradeReady'), true);
});

test('Follower Chao & Big upgrades spawn companions, Heal Mastery works, diverse Zone 4 projectiles + frost slow', () => {
  const meta = Rules.createDefaultMetaSave();
  meta.highestZoneCleared = 3; // Unlock Zone 4 Eggman Fortress
  const run = Rules.createRunStatePure(meta, 'amy', 4, 999);
  Rules.applyUpgradeChoicePure(run, { upgradeId: 'fire_fists', rarityMult: 1.0, name: 'Fire' });
  Rules.applyUpgradeChoicePure(run, { upgradeId: 'lightning_arc', rarityMult: 1.0, name: 'Lightning' });
  Rules.applyUpgradeChoicePure(run, { upgradeId: 'heal_mastery', rarityMult: 1.0, name: 'Heal' });
  Rules.applyUpgradeChoicePure(run, { upgradeId: 'follower_chao', rarityMult: 1.0, name: 'Chao Guardian' });
  Rules.applyUpgradeChoicePure(run, { upgradeId: 'follower_big', rarityMult: 1.0, name: 'Big the Cat' });

  assert.equal(run.companions.length, 2, 'Chao and Big followers should spawn');
  assert.ok(run.companions.some((c) => c.kind === 'chao'));
  assert.ok(run.companions.some((c) => c.kind === 'big'));

  // Position enemy nearby and verify hero + companions damage it
  const targetA = run.layout.enemies[0];
  const targetB = run.layout.enemies[1];
  targetA.x = run.player.x;
  targetA.z = run.player.z - 1.5;
  targetA.hp = 800;
  targetA.maxHp = 800;
  targetB.x = run.player.x + 1.8;
  targetB.z = run.player.z - 1.5;
  targetB.hp = 800;
  targetB.maxHp = 800;

  Rules.stepGauntletPure(run, 0.05, {});
  assert.ok(targetA.hp < 800);
  assert.ok(targetB.hp < 800);
  assert.ok(targetA.burnTimer > 0);

  // Vital Recovery reduces Amy's Ultimate cooldown (45 * 0.92 - 8 = 33.4) and boosts ring heal!
  run.player.hp = 10;
  const ultRes = Rules.triggerUltimatePure(run);
  assert.equal(ultRes.ok, true);
  assert.equal(ultRes.name, 'Hammer Spin');
  assert.equal(Number(ultRes.cooldown.toFixed(1)), 33.4);
  // Advance past 4s ultimate so enemy projectile testing proceeds unfrozen
  for (let i = 0; i < 85; i++) {
    run.player.hp = run.player.maxHp;
    run.player.contactDamageCooldown = 1;
    Rules.stepGauntletPure(run, 0.05, {});
  }
  run.player.hp = run.player.maxHp;
  run.enemyProjectiles = [];
  run.layout.enemies = run.layout.enemies.filter((e) => !e.isBoss);
  run.bossSpawned = false;

  // Zone 4 finale boss (5/5 Dr. Eggman) bullet-hell barrage spawns diverse styles (laser, missile/rocket, frost)
  run.zoneBossesDefeated = 4;
  run.nextBossKillThreshold = Rules.getBossKillThresholdPure(run.layout.zone, 4);
  run.zoneKills = run.nextBossKillThreshold;
  Rules.stepGauntletPure(run, 0.05, {});
  const eggman = run.layout.enemies.find((e) => e.typeId === 'boss_eggman');
  assert.ok(eggman, 'Dr. Eggman boss (5/5) should spawn in Zone 4');
  eggman.x = run.player.x + 8;
  eggman.z = run.player.z;
  eggman.slamTimer = 0;
  eggman.atkCooldown = 0;
  run.player.maxHp = 500;
  run.player.hp = 500;
  for (let i = 0; i < 60; i++) {
    run.player.hp = run.player.maxHp;
    run.player.contactDamageCooldown = 1;
    Rules.stepGauntletPure(run, 0.05, {});
    if (run.enemyProjectiles.length >= 10) break;
  }
  assert.ok(
    run.enemyProjectiles.length >= 10,
    `Expected Eggman bullet-hell spiral (>= 10 projectiles) in Zone 4, got ${run.enemyProjectiles.length}`
  );
  const styles = new Set(run.enemyProjectiles.map((p) => p.style));
  assert.ok(styles.size >= 2, `Expected diverse projectile styles (got ${[...styles].join(', ')})`);

  // Verify frost projectile applies slowTimer to player and reduces effective move speed
  const frostProj = run.enemyProjectiles.find((p) => p.slowSec > 0) || {
    uid: 999999,
    x: run.player.x,
    z: run.player.z,
    vx: 0,
    vz: 0,
    dmg: 4,
    life: 2,
    maxLife: 2,
    radius: 0.6,
    color: '#38bdf8',
    style: 'frost',
    slowSec: 2.0,
    hasTrail: true,
    trail: [],
  };
  frostProj.x = run.player.x;
  frostProj.z = run.player.z;
  run.enemyProjectiles.push(frostProj);
  run.ringsHeld = 0;
  run.ringScatterTimer = 0;
  const speedNormal = Rules.getHeroEffectiveStatsPure('amy', 1, run).walkSpeed;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.ok(run.player.slowTimer > 0.5, 'Frost projectile hit must apply slowTimer');
  const speedSlowed = Rules.getHeroEffectiveStatsPure('amy', 1, run).walkSpeed;
  assert.ok(speedSlowed < speedNormal * 0.7, `Slowed player walkSpeed (${speedSlowed}) must be significantly reduced from ${speedNormal}`);
});

test('20 unique bosses across Levels 1-4: custom mini-bosses (1-2) and valid GLBs (3-5)', () => {
  assert.equal(Rules.BOSSES_PER_ZONE, 5);
  const seen = new Set();
  for (let zi = 0; zi < 4; zi++) {
    const zone = Rules.ZONES[zi];
    assert.equal(zone.bossIds.length, 5, `${zone.name} must have 5 bosses`);
    zone.bossIds.forEach((bId, bi) => {
      assert.equal(seen.has(bId), false, `Duplicate boss id across Levels 1-4: ${bId}`);
      seen.add(bId);
      const def = Rules.ENEMY_TYPES[bId];
      assert.ok(def && def.isBoss, `Missing boss definition: ${bId}`);
      if (bi < 2) {
        assert.ok(!def.modelUrl, `Boss ${bi + 1}/5 (${bId}) should use custom built 3D mini-boss`);
      } else {
        assert.ok(def.modelUrl, `Boss ${bi + 1}/5 (${bId}) should use a GLB model`);
        const rel = decodeURI(def.modelUrl.replace(/^\/+/, ''));
        const abs = path.resolve(process.cwd(), rel);
        assert.ok(fs.existsSync(abs), `Missing GLB file for ${bId}: ${abs}`);
      }
    });
  }
  assert.equal(seen.size, 20, 'All 20 bosses across Levels 1-4 must be unique');
});

test('Guaranteed upgrade after every boss 1-5; portal unlocks on boss 5; advancing resets upgrades', () => {
  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'knuckles', 1, 2025);

  for (let b = 0; b < 5; b++) {
    run.zoneKills = run.nextBossKillThreshold;
    Rules.stepGauntletPure(run, 0.05, {});
    const boss = run.layout.enemies.find((e) => e.alive && e.isBoss);
    assert.ok(boss, `Boss ${b + 1}/5 should spawn`);
    assert.equal(boss.typeId, Rules.ZONES[0].bossIds[b]);
    boss.hp = 1;
    boss.x = run.player.x;
    boss.z = run.player.z - 1.2;
    run.player.atkCooldown = 0;
    Rules.stepGauntletPure(run, 0.05, {});
    assert.equal(boss.alive, false);
    assert.equal(run.zoneBossesDefeated, b + 1);
    assert.equal(run.layout.portalUnlocked, false, 'Portal waits 5s before spawning after Boss 5/5');
    if (b === 4) {
      assert.ok(run.portalSpawnTimer > 4.5, 'Boss 5/5 must start 5s Exit Ring countdown');
    }

    // Wait for guaranteed upgrade modal after every single boss
    let opened = false;
    for (let t = 0; t < 30; t++) {
      Rules.stepGauntletPure(run, 0.05, {});
      if (run.status === 'upgrade') {
        opened = true;
        break;
      }
    }
    assert.equal(opened, true, `Boss ${b + 1}/5 must guarantee an upgrade choice`);
    const pick = run.pendingUpgradeChoices[0];
    Rules.applyUpgradeChoicePure(run, pick);
    assert.equal(run.status, 'playing');
  }

  // Wait remaining ~4s of the 5s Exit Ring delay and verify it spawns close but just off screen!
  const bounds = { minDx: -18, maxDx: 18, minDz: -14, maxDz: 12 };
  for (let t = 0; t < 110; t++) {
    run.player.hp = run.player.maxHp;
    run.player.contactDamageCooldown = 1;
    Rules.stepGauntletPure(run, 0.05, { projBounds: bounds });
    if (run.layout.portalUnlocked) break;
  }
  assert.equal(run.layout.portalUnlocked, true, 'Exit Ring must unlock after 5s delay');
  const pdx = Rules.wrapDelta(run.layout.portalPos.x, run.player.x, Rules.ARENA_HALF_SIZE);
  const pdz = Rules.wrapDelta(run.layout.portalPos.z, run.player.z, Rules.ARENA_HALF_SIZE);
  assert.ok(
    Math.abs(pdx) > bounds.maxDx || Math.abs(pdz) > Math.abs(bounds.minDz),
    `Exit Ring (${pdx.toFixed(1)}, ${pdz.toFixed(1)}) must spawn just off screen`
  );
  assert.ok(Math.hypot(pdx, pdz) < 30, 'Exit Ring must stay very close to the player');

  // Add extra follower & potion buffs, then enter Exit Goal Ring -> ALL upgrades reset!
  Rules.applyUpgradeChoicePure(run, { upgradeId: 'follower_big', rarityMult: 1.0, name: 'Big' });
  run.frenzyTimer = 8;
  run.powerPotionTimer = 8;
  assert.ok(Object.keys(run.upgrades).length >= 1);
  assert.ok(run.companions.length >= 1);

  Rules.advanceToNextFloorPure(run);
  assert.equal(run.globalZoneNum, 2);
  assert.equal(run.zoneBossesDefeated, 0);
  assert.equal(Object.keys(run.upgrades).length, 0, 'Upgrades must reset on advancing to next level');
  assert.equal(run.upgradeRarityPower, 0);
  assert.equal(run.companions.length, 0, 'Companions must reset on advancing to next level');
  assert.equal(run.frenzyTimer, 0);
  assert.equal(run.powerPotionTimer, 0);
});

test('Hard Mode (Zone 5+) reuses Zone 1 bosses with red aura flag, reflective shield, jump, and dash', () => {
  const meta = Rules.createDefaultMetaSave();
  meta.highestZoneCleared = 7;
  meta.heroes.tails.level = 40;
  const run = Rules.createRunStatePure(meta, 'tails', 5, 888);
  run.layout.enemies = []; // isolate boss test
  run.zoneKills = run.nextBossKillThreshold;
  Rules.stepGauntletPure(run, 0.05, {});
  const boss = run.layout.enemies.find((e) => e.alive && e.isBoss);
  assert.ok(boss);
  assert.equal(boss.typeId, Rules.ZONES[0].bossIds[0], 'Zone 5 (Hard Mode) must reuse Zone 1 bosses');
  assert.equal(boss.isHardMode, true, 'Zone 5+ boss must have isHardMode=true');

  // Test Reflective Shield bounces player projectile back into enemyProjectiles
  boss.shieldTimer = 2.5;
  boss.x = run.player.x;
  boss.z = run.player.z - 6;
  run.projectiles.push({
    uid: 77777,
    style: 'twin_bolt',
    color: '#f59e0b',
    x: boss.x,
    z: boss.z,
    vx: 0,
    vz: -10,
    dmg: 25,
    aoeRadius: 0,
    pierceLeft: 1,
    hitUids: new Set(),
    life: 1.0,
  });
  const eProjBefore = run.enemyProjectiles.length;
  const bossHpBefore = boss.hp;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(boss.hp, bossHpBefore, 'Shielded boss must reflect projectile without taking damage');
  assert.ok(run.enemyProjectiles.length > eProjBefore, 'Reflected projectile must become an enemy projectile');
  assert.equal(run.events.some((ev) => ev.type === 'projectileReflected'), true);

  // Test Hard Mode Boss Jump lifts jumpY > 0 and lands cleanly
  boss.shieldTimer = 0;
  boss.jumpStartX = boss.x;
  boss.jumpStartZ = boss.z;
  boss.jumpTargetX = run.player.x;
  boss.jumpTargetZ = run.player.z;
  boss.jumpDuration = 0.5;
  boss.jumpTimer = 0.5;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.ok(boss.jumpY > 0.5, `Jumping boss must elevate jumpY > 0.5, got ${boss.jumpY}`);
  for (let i = 0; i < 15; i++) {
    run.player.hp = run.player.maxHp;
    Rules.stepGauntletPure(run, 0.05, {});
  }
  assert.equal(boss.jumpY, 0, 'Boss must land back at jumpY=0');

  // Test Hard Mode Boss Dash lunges rapidly
  boss.dashDirX = 1;
  boss.dashDirZ = 0;
  boss.dashTimer = 0.2;
  const preDashX = boss.x;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.ok(Math.abs(Rules.wrapDelta(boss.x, preDashX)) > 0.5, 'Dashing boss must lunge rapidly');
});

test('Exact directional melee cone hitbox does NOT hit enemies behind Knuckles', () => {
  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'knuckles', 1, 321);
  run.layout.enemies = [];
  const front = {
    uid: 1001,
    typeId: 'motobug',
    name: 'Front Bug',
    policy: 'chaser',
    tags: ['ground'],
    isArmored: false,
    isBoss: false,
    isElite: false,
    x: 0,
    z: -1.6,
    vx: 0,
    vz: 0,
    faceYaw: 0,
    hp: 500,
    maxHp: 500,
    baseDmgZone: 5,
    dmg: 5,
    baseSpeed: 0,
    speed: 0,
    range: 1.0,
    attackInterval: 99,
    atkCooldown: 99,
    radius: 0.65,
    scale: 1,
    xpValue: 10,
    alive: true,
  };
  const back = { ...front, uid: 1002, name: 'Back Bug', x: 0, z: 1.8 };
  run.layout.enemies.push(front, back);
  run.player.x = 0;
  run.player.z = 0;
  run.player.atkCooldown = 0;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.ok(front.hp < 500, 'Enemy in front of Knuckles must be hit');
  assert.equal(back.hp, 500, 'Enemy directly behind Knuckles must NOT be hit by directional melee cone');
  const coneFx = run.aoeEffects.find((f) => f.kind === 'melee_cone');
  assert.ok(coneFx, 'Melee attack must emit melee_cone visual effect');
  assert.ok(coneFx.halfAngle < Math.PI / 2, 'Knuckles melee cone must be strictly directional (< 180°)');
});

test('Projectile speed scales linearly from 40% (Lv 1) to 100% (Lv 8)', () => {
  assert.ok(Math.abs(Rules.getProjectileSpeedMultForZone(1) - 0.4) < 1e-6);
  assert.ok(Math.abs(Rules.getProjectileSpeedMultForZone(8) - 1.0) < 1e-6);
  assert.ok(Math.abs(Rules.getProjectileSpeedMultForZone(99) - 1.0) < 1e-6);
  const step = 0.6 / 7;
  for (let z = 1; z <= 8; z++) {
    const expected = 0.4 + (z - 1) * step;
    assert.ok(
      Math.abs(Rules.getProjectileSpeedMultForZone(z) - expected) < 1e-6,
      `Zone ${z} projectile speed mult should be ${expected}`
    );
  }

  // Verify actual spawned reflected laser velocity reflects Level 1 (0.4x) vs Level 8 (1.0x)
  const makeShieldTest = (zoneNum) => {
    const meta = Rules.createDefaultMetaSave();
    meta.highestZoneCleared = 7;
    const run = Rules.createRunStatePure(meta, 'tails', zoneNum, 555);
    run.layout.enemies = [];
    run.zoneKills = run.nextBossKillThreshold;
    Rules.stepGauntletPure(run, 0.05, {});
    const boss = run.layout.enemies.find((e) => e.alive && e.isBoss);
    boss.shieldTimer = 3.0;
    boss.x = run.player.x;
    boss.z = run.player.z - 6;
    run.projectiles.push({
      uid: 88888,
      style: 'twin_bolt',
      color: '#f59e0b',
      x: boss.x,
      z: boss.z,
      vx: 0,
      vz: -10,
      dmg: 25,
      aoeRadius: 0,
      pierceLeft: 1,
      hitUids: new Set(),
      life: 1.0,
    });
    Rules.stepGauntletPure(run, 0.05, {});
    const ep = run.enemyProjectiles[0];
    assert.ok(ep, `Zone ${zoneNum} reflected projectile must spawn`);
    return Math.hypot(ep.vx, ep.vz);
  };
  const spd1 = makeShieldTest(1);
  const spd8 = makeShieldTest(8);
  assert.ok(Math.abs(spd1 / spd8 - 0.4) < 0.02, `Expected Lv1/Lv8 speed ratio ~0.40, got ${(spd1 / spd8).toFixed(3)}`);
});

test('25 kills required between every boss and off-screen projectiles are permanently despawned', () => {
  assert.equal(Rules.KILLS_BETWEEN_BOSSES, 25);
  for (let b = 0; b < 5; b++) {
    assert.equal(Rules.getBossKillThresholdPure(Rules.ZONES[0], b), (b + 1) * 25);
    assert.equal(Rules.getBossKillThresholdPure(Rules.ZONES[3], b), (b + 1) * 25);
  }

  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'sonic', 1, 909);
  assert.equal(run.nextBossKillThreshold, 25);
  run.zoneKills = 24;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.layout.enemies.some((e) => e.alive && e.isBoss), false, 'Boss must NOT spawn at 24 kills');
  run.zoneKills = 25;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.layout.enemies.some((e) => e.alive && e.isBoss), true, 'Boss must spawn at 25 kills');

  // Off-screen projectile despawn: once outside projBounds (or exitedScreen=true), removed forever
  run.enemyProjectiles.push(
    { uid: 70001, x: 25, z: 0, vx: 2, vz: 0, dmg: 5, life: 9, maxLife: 9, color: '#ef4444', style: 'orb', radius: 0.36 },
    { uid: 70002, x: 4, z: 0, vx: 1, vz: 0, dmg: 5, life: 9, maxLife: 9, color: '#ef4444', style: 'orb', radius: 0.36, exitedScreen: true }
  );
  run.projectiles.push(
    { uid: 70003, style: 'twin_bolt', color: '#38bdf8', x: -30, z: 0, vx: -5, vz: 0, dmg: 10, aoeRadius: 0, pierceLeft: 1, hitUids: new Set(), life: 5 }
  );
  Rules.stepGauntletPure(run, 0.05, { projBounds: { minDx: -18, maxDx: 18, minDz: -14, maxDz: 12 } });
  assert.equal(run.enemyProjectiles.some((p) => p.uid === 70001), false, 'Off-screen enemy projectile must despawn');
  assert.equal(run.enemyProjectiles.some((p) => p.uid === 70002), false, 'exitedScreen enemy projectile must despawn');
  assert.equal(run.projectiles.some((p) => p.uid === 70003), false, 'Off-screen player projectile must despawn');

  // Walking over the old coordinates must never resurrect those projectiles
  run.player.x = 25;
  Rules.stepGauntletPure(run, 0.05, { projBounds: { minDx: -18, maxDx: 18, minDz: -14, maxDz: 12 } });
  assert.equal(run.enemyProjectiles.some((p) => p.uid === 70001), false);
});

test('Bosses have +50% HP and unique active movement patterns', () => {
  const validPatterns = new Set(['retreat_dash', 'orbit_loop', 'charge_lunge', 'strafe_hop', 'relentless_march']);
  const bossEntries = Object.values(Rules.ENEMY_TYPES).filter((d) => d.isBoss);
  assert.ok(bossEntries.length >= 20);
  const usedPatterns = new Set();
  for (const b of bossEntries) {
    assert.ok(validPatterns.has(b.movePattern), `${b.id} must have a valid movePattern (got ${b.movePattern})`);
    usedPatterns.add(b.movePattern);
  }
  assert.equal(usedPatterns.size, 5, 'All 5 boss movement patterns must be used');
  assert.equal(Rules.ENEMY_TYPES.boss_gh_mototank.baseHp, 465);
  assert.equal(Rules.ENEMY_TYPES.boss_gh_spina.baseHp, 765);
  assert.equal(Rules.ENEMY_TYPES.boss_rusty_rose.baseHp, 930);
  assert.equal(Rules.ENEMY_TYPES.boss_eggman.baseHp, 2250);

  // Verify retreat_dash actually pulls away then triggers dash back toward player
  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'sonic', 1, 444);
  run.layout.enemies = [];
  run.zoneBossesDefeated = 4; // Rusty Rose (retreat_dash)
  run.nextBossKillThreshold = 125;
  run.zoneKills = 125;
  Rules.stepGauntletPure(run, 0.05, {});
  const boss = run.layout.enemies.find((e) => e.alive && e.isBoss);
  assert.ok(boss && boss.movePattern === 'retreat_dash');
  boss.slamTimer = 99;
  boss.x = run.player.x + 5;
  boss.z = run.player.z;
  boss.patternPhase = 'retreat';
  boss.patternTimer = 0.5;
  const distStart = Rules.wrapDistance(boss.x, boss.z, run.player.x, run.player.z);
  for (let i = 0; i < 6; i++) {
    run.player.hp = run.player.maxHp;
    Rules.stepGauntletPure(run, 0.05, {});
  }
  const distRetreat = Rules.wrapDistance(boss.x, boss.z, run.player.x, run.player.z);
  assert.ok(distRetreat > distStart, `retreat_dash boss must pull back (${distRetreat.toFixed(2)} > ${distStart.toFixed(2)})`);
  let sawDash = false;
  for (let i = 0; i < 12; i++) {
    run.player.hp = run.player.maxHp;
    Rules.stepGauntletPure(run, 0.05, {});
    if (boss.dashTimer > 0) sawDash = true;
  }
  assert.equal(sawDash, true, 'retreat_dash boss must dash back toward player after retreating');
});

test('Ring pickup heals 5% of max HP and Ultimate Attack freezes enemies/projectiles, defers KO, and resumes trajectory', () => {
  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'sonic', 1, 777);
  run.player.hp = Math.floor(run.player.maxHp * 0.5);
  const beforeHp = run.player.hp;
  run.layout.pickups.push({
    uid: 888001,
    kind: 'ring',
    x: run.player.x,
    z: run.player.z,
    value: 1,
    collected: false,
  });
  Rules.stepGauntletPure(run, 0.05, {});
  const expectedGain = Math.max(1, Math.round(run.player.maxHp * 0.05));
  assert.equal(run.player.hp - beforeHp, expectedGain, 'Ring pickup must heal 5% of maxHp');

  const e1 = run.layout.enemies[0];
  const e2 = run.layout.enemies[1];
  run.layout.enemies = [e1, e2];
  e1.x = run.player.x + 2.0; e1.z = run.player.z; e1.hp = 5; e1.maxHp = 5; e1.alive = true;
  e2.x = run.player.x - 2.0; e2.z = run.player.z; e2.hp = 5000; e2.maxHp = 5000; e2.alive = true;
  const e2StartX = e2.x;
  const ep = {
    uid: 999111,
    x: run.player.x + 5.0,
    z: run.player.z,
    vx: -4.0,
    vz: 1.5,
    dmg: 25,
    life: 6.0,
    maxLife: 6.0,
    radius: 0.35,
    color: '#ef4444',
    style: 'orb',
    hasTrail: false,
    trail: [],
  };
  run.enemyProjectiles = [ep];
  const epStartX = ep.x;
  const epStartZ = ep.z;

  const startX = run.player.x;
  const startZ = run.player.z;
  const trig = Rules.triggerUltimatePure(run);
  assert.equal(trig.ok, true);
  assert.equal(trig.name, 'Spin Attack');
  assert.equal(trig.duration, 4.0);

  for (let i = 0; i < 40; i++) {
    Rules.stepGauntletPure(run, 0.05, { moveX: 1, moveZ: 1 });
  }
  assert.ok(run.ultimate && run.ultimate.timer > 0);
  assert.equal(e2.x, e2StartX, 'Enemy movement must freeze during ultimate');
  assert.equal(ep.x, epStartX, 'Enemy projectile X must freeze during ultimate');
  assert.equal(ep.z, epStartZ, 'Enemy projectile Z must freeze during ultimate');
  assert.ok(e1.hp <= 0, 'Enemy hit to <= 0 HP must hold deferred HP');
  assert.equal(e1.alive, true, 'Enemy must remain alive until ultimate ends');

  for (let i = 0; i < 45; i++) {
    Rules.stepGauntletPure(run, 0.05, {});
  }
  assert.equal(run.ultimate, null);
  assert.equal(run.player.x, startX, 'Sonic returns to pre-ultimate origin');
  assert.equal(run.player.z, startZ, 'Sonic returns to pre-ultimate origin');
  assert.equal(e1.alive, false, 'Deferred KO enemy must die immediately upon unfreezing');
  assert.ok(ep.x < epStartX, 'Unfrozen projectile must resume exact negative X velocity');
  assert.ok(ep.z > epStartZ, 'Unfrozen projectile must resume exact positive Z velocity');
});

test('All 8 playable heroes trigger their unique 4s Ultimate Attack cleanly with new Silver/Mighty/Tikal specs', () => {
  const expected = {
    sonic: { name: 'Spin Attack', minHits: 20, dealsDirectDmg: true },
    shadow: { name: 'Dual Pistols', minHits: 20, dealsDirectDmg: true },
    knuckles: { name: 'Knuckles Punch', minHits: 1, dealsDirectDmg: true },
    tails: { name: 'Flying Tornado', minHits: 30, dealsDirectDmg: true },
    amy: { name: 'Hammer Spin', minHits: 15, dealsDirectDmg: true },
    silver: { name: 'Psychic Storm', minHits: 12, dealsDirectDmg: false },
    mighty: { name: 'Earth Fissure', minHits: 1, dealsDirectDmg: true },
    tikal: { name: 'Chao Guardian', minHits: 1, dealsDirectDmg: false },
  };
  for (const [heroId, spec] of Object.entries(expected)) {
    const meta = Rules.createDefaultMetaSave();
    const run = Rules.createRunStatePure(meta, heroId, 1, 555);
    const enemy = run.layout.enemies[0];
    enemy.x = run.player.x + 1.5;
    enemy.z = run.player.z;
    enemy.hp = 50000;
    enemy.maxHp = 50000;
    run.layout.enemies = [enemy];
    const startHp = enemy.hp;

    const res = Rules.triggerUltimatePure(run);
    assert.equal(res.ok, true, `${heroId} ultimate must trigger`);
    assert.equal(res.name, spec.name);
    let maxHitsSeen = 0;
    for (let i = 0; i < 85; i++) {
      if (!spec.dealsDirectDmg) {
        run.player.atkCooldown = 99;
        run.player.contactDamageCooldown = 1;
        run.ringScatterTimer = 0.5;
      }
      Rules.stepGauntletPure(run, 0.05, {});
      if (run.ultimate && run.ultimate.hitsDone > maxHitsSeen) {
        maxHitsSeen = run.ultimate.hitsDone;
      }
    }
    assert.equal(run.ultimate, null, `${heroId} ultimate must finish after 4s`);
    assert.ok(maxHitsSeen >= spec.minHits, `${heroId} expected >= ${spec.minHits} hits, got ${maxHitsSeen}`);
    if (spec.dealsDirectDmg) {
      assert.ok(enemy.hp < startHp, `${heroId} ultimate must deal damage`);
    } else if (heroId === 'silver') {
      assert.equal(enemy.hp, startHp, 'Silver ult must NOT deal direct damage');
      assert.equal(enemy.weaknessDebuff, true, 'Silver ult must apply indefinite weaknessDebuff');
    } else if (heroId === 'tikal') {
      assert.ok(run.tikalChaoGuardian && run.tikalChaoGuardian.active, 'Tikal ult must summon Chao Guardian');
      assert.equal(run.companions.filter((c) => c.isTikalGuardian).length, 1, 'Tikal max 1 guardian Chao');
    }
  }
});

test('Silver Psychic Storm weakness debuff 1-shots non-bosses and deals +20% to bosses indefinitely', () => {
  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'silver', 1, 303);
  const grunt = { ...run.layout.enemies[0], uid: 9001, isBoss: false, x: run.player.x + 2, z: run.player.z, hp: 9999, maxHp: 9999, alive: true, weaknessDebuff: false };
  const boss = { ...run.layout.enemies[0], uid: 9002, isBoss: true, x: run.player.x + 3, z: run.player.z, hp: 5000, maxHp: 5000, alive: true, weaknessDebuff: false };
  run.layout.enemies = [grunt, boss];

  Rules.triggerUltimatePure(run);
  for (let i = 0; i < 85; i++) {
    run.player.atkCooldown = 99;
    Rules.stepGauntletPure(run, 0.05, {});
  }
  assert.equal(grunt.weaknessDebuff, true);
  assert.equal(boss.weaknessDebuff, true);
  assert.equal(grunt.hp, 9999, 'Psychic Storm deals 0 direct dmg to non-boss');
  assert.equal(boss.hp, 5000, 'Psychic Storm deals 0 direct dmg to boss');

  // Next non-ultimate attack 1-shots the non-boss enemy!
  run.player.atkCooldown = 0;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(grunt.alive, false, 'Weakened non-boss enemy must be 1-shot on next attack');

  // Boss takes +20% amplified damage indefinitely (step multiple ticks so Silver's ranged shot connects)
  const bossHpBefore = boss.hp;
  const runCtrl = Rules.createRunStatePure(meta, 'silver', 1, 303);
  const bossCtrl = { ...boss, uid: 9003, weaknessDebuff: false, hp: 5000, maxHp: 5000, alive: true, x: runCtrl.player.x + 3, z: runCtrl.player.z };
  runCtrl.layout.enemies = [bossCtrl];
  runCtrl.projectiles = [];
  for (let i = 0; i < 12; i++) {
    runCtrl.player.hp = runCtrl.player.maxHp;
    runCtrl.player.contactDamageCooldown = 1;
    runCtrl.player.atkCooldown = i === 0 ? 0 : 99;
    Rules.stepGauntletPure(runCtrl, 0.05, {});
  }
  const normalHitDmg = 5000 - bossCtrl.hp;

  run.status = 'playing';
  run.hitstopTimer = 0;
  run.layout.enemies = [boss];
  run.projectiles = [];
  boss.hp = 5000;
  boss.alive = true;
  boss.x = run.player.x + 3;
  boss.z = run.player.z;
  for (let i = 0; i < 12; i++) {
    run.player.hp = run.player.maxHp;
    run.player.contactDamageCooldown = 1;
    run.player.atkCooldown = i === 0 ? 0 : 99;
    Rules.stepGauntletPure(run, 0.05, {});
  }
  const weakBossDmg = 5000 - boss.hp;
  assert.ok(normalHitDmg > 0, `Normal Silver hit must connect (got ${normalHitDmg})`);
  assert.ok(weakBossDmg > normalHitDmg * 1.15, `Weakened boss must take +20% dmg (${weakBossDmg} vs ${normalHitDmg})`);
  assert.equal(boss.weaknessDebuff, true, 'Weakness debuff on boss persists indefinitely');
  assert.ok(bossHpBefore > 0);
});

test('Mighty Earth Fissure erupts straight off screen through closest enemy for 10x damage', () => {
  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'mighty', 1, 404);
  const stats = Rules.getHeroEffectiveStatsPure('mighty', 1, run);
  const closeEnemy = { ...run.layout.enemies[0], uid: 9101, x: run.player.x + 4, z: run.player.z, hp: 5000, maxHp: 5000, alive: true, radius: 0.65 };
  const farOnLine = { ...run.layout.enemies[0], uid: 9102, x: run.player.x + 28, z: run.player.z, hp: 5000, maxHp: 5000, alive: true, radius: 0.65 };
  const offLine = { ...run.layout.enemies[0], uid: 9103, x: run.player.x + 12, z: run.player.z + 12, hp: 5000, maxHp: 5000, alive: true, radius: 0.65 };
  run.layout.enemies = [closeEnemy, farOnLine, offLine];

  const trig = Rules.triggerUltimatePure(run);
  assert.equal(trig.name, 'Earth Fissure');
  assert.ok(run.aoeEffects.some((f) => f.kind === 'ult_fissure_telegraph'));

  let sawFissure = false;
  for (let i = 0; i < 85; i++) {
    run.player.atkCooldown = 99;
    Rules.stepGauntletPure(run, 0.05, {});
    if (run.events.some((ev) => ev.type === 'ultimateFissure')) sawFissure = true;
  }
  assert.ok(closeEnemy.hp < 5000, 'Closest enemy on fissure line must be hit');
  assert.ok(farOnLine.hp < 5000, 'Far off-screen enemy along straight fissure line must be hit');
  assert.equal(offLine.hp, 5000, 'Enemy far off the fissure line must NOT be hit');
  const dealt = 5000 - closeEnemy.hp;
  assert.ok(dealt >= stats.atkDmg * 8.5, `Earth Fissure must deal ~10x damage (got ${dealt} vs base ${stats.atkDmg})`);
  assert.equal(sawFissure, true, 'ultimateFissure event must fire on eruption');
});

test('Tikal Chao Guardian caps at 1, clears enemy projectiles every 7s with 2s popup, and is lost on hit', () => {
  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'tikal', 1, 505);
  run.layout.enemies = [];

  Rules.triggerUltimatePure(run);
  for (let i = 0; i < 85; i++) Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.companions.filter((c) => c.isTikalGuardian).length, 1);

  // Triggering a second time still caps at max 1 guardian Chao
  run.ultCooldownRemaining = 0;
  Rules.triggerUltimatePure(run);
  for (let i = 0; i < 85; i++) Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.companions.filter((c) => c.isTikalGuardian).length, 1, 'Tikal must never have > 1 Chao Guardian');

  // Spawn enemy projectile and advance until 7s help pulse fires
  run.enemyProjectiles.push({
    uid: 92001,
    x: run.player.x + 8,
    z: run.player.z,
    vx: 0,
    vz: 0,
    dmg: 5,
    life: 20,
    maxLife: 20,
    radius: 0.3,
    color: '#ef4444',
    style: 'orb',
  });
  let sawChaoHelp = false;
  for (let i = 0; i < 160; i++) {
    run.player.hp = run.player.maxHp;
    run.player.contactDamageCooldown = 1;
    run.ringScatterTimer = 0.5;
    Rules.stepGauntletPure(run, 0.05, {});
    if (run.events.some((ev) => ev.type === 'chaoHelp')) {
      sawChaoHelp = true;
      break;
    }
  }
  assert.equal(sawChaoHelp, true, 'Chao Guardian must trigger help event every 7s');
  assert.equal(run.enemyProjectiles.length, 0, 'Chao Guardian must remove all enemy projectiles');
  assert.ok(run.tikalChaoGuardian && run.tikalChaoGuardian.popupTimer >= 1.8 && run.tikalChaoGuardian.popupTimer <= 2.05, 'chao is helping popup lasts 2s');

  // Getting hit (even with rings!) dismisses Tikal's Chao Guardian
  run.ringScatterTimer = 0;
  run.ringsHeld = 5;
  run.enemyProjectiles.push({
    uid: 92002,
    x: run.player.x,
    z: run.player.z,
    vx: 0,
    vz: 0,
    dmg: 5,
    life: 5,
    maxLife: 5,
    radius: 0.5,
    color: '#ef4444',
    style: 'orb',
  });
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.tikalChaoGuardian, null, 'Chao Guardian must be lost when Tikal gets hit');
  assert.equal(run.companions.filter((c) => c.isTikalGuardian).length, 0);
  assert.ok(run.events.some((ev) => ev.type === 'chaoGuardianLost'));
});

test('Running out of HP plays 2s dying animation before gameover summary transition', () => {
  const meta = Rules.createDefaultMetaSave();
  const run = Rules.createRunStatePure(meta, 'sonic', 1, 606);
  run.ringsHeld = 0;
  run.ringScatterTimer = 0;
  run.player.hp = 5;
  run.layout.enemies = [];
  run.enemyProjectiles.push({
    uid: 93001,
    x: run.player.x,
    z: run.player.z,
    vx: 0,
    vz: 0,
    dmg: 50,
    life: 5,
    maxLife: 5,
    radius: 0.5,
    color: '#ef4444',
    style: 'orb',
  });
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.status, 'dying', 'Must enter dying status before gameover');
  assert.ok(run.deathTimer > 1.9 && run.deathTimer <= 2.0, 'Must run 2s death animation');
  assert.ok(run.events.some((ev) => ev.type === 'playerDying'));

  // After 1s still dying
  for (let i = 0; i < 20; i++) Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.status, 'dying', 'Must remain in dying state halfway through 2s animation');

  // After full 2s transitions cleanly to gameover
  let sawGameover = false;
  for (let i = 0; i < 25; i++) {
    Rules.stepGauntletPure(run, 0.05, {});
    if (run.events.some((ev) => ev.type === 'gameover')) sawGameover = true;
  }
  assert.equal(run.status, 'gameover', 'Must transition to gameover after 2s death animation');
  assert.equal(sawGameover, true, 'gameover event must emit when 2s death animation ends');
});

