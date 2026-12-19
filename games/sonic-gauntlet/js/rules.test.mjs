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

  // Reaching bossKillsTarget spawns the Zone Boss
  run.zoneKills = run.layout.bossKillsTarget;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(run.bossSpawned, true);
  assert.ok(run.layout.enemies.some((e) => e.alive && e.isBoss && e.typeId === 'boss_rusty_rose'));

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

  const rouge = run.layout.enemies.find((e) => e.typeId === 'boss_rouge');
  assert.ok(rouge, 'Zone 2 boss Rouge the Bat should spawn');
  rouge.hp = 1;
  rouge.x = run.player.x + 0.5;
  rouge.z = run.player.z;
  run.player.atkCooldown = 0;
  Rules.stepGauntletPure(run, 0.05, {});
  assert.equal(rouge.alive, false);
  assert.equal(run.layout.portalUnlocked, true, 'Defeating boss unlocks Goal Ring portal');

  // After short explosion celebration delay, boss rare upgrade modal triggers!
  let sawUpgrade = false;
  for (let i = 0; i < 30; i++) {
    Rules.stepGauntletPure(run, 0.05, {});
    if (run.status === 'upgrade') {
      sawUpgrade = true;
      break;
    }
  }
  assert.equal(sawUpgrade, true, 'Defeating Zone Boss must open rare upgrade modal');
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

  // Heal mastery reduces Amy's heal cooldown (60 * 0.92 - 15 = 40.2)
  run.player.hp = 10;
  const healRes = Rules.triggerHealSkillPure(run);
  assert.equal(healRes.ok, true);
  assert.equal(healRes.cooldown, 40.2);

  // Zone 4 Eggman Fortress bullet-hell barrage spawns diverse styles (laser, missile/rocket, frost)
  run.zoneKills = run.layout.bossKillsTarget;
  Rules.stepGauntletPure(run, 0.05, {});
  const eggman = run.layout.enemies.find((e) => e.typeId === 'boss_eggman');
  assert.ok(eggman, 'Dr. Eggman boss should spawn in Zone 4');
  eggman.x = run.player.x + 8;
  eggman.z = run.player.z;
  eggman.slamTimer = 0;
  eggman.atkCooldown = 0;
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
