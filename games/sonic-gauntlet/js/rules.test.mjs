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

  // Heal mastery reduces Amy's heal cooldown (60 * 0.92 - 15 = 40.2)
  run.player.hp = 10;
  const healRes = Rules.triggerHealSkillPure(run);
  assert.equal(healRes.ok, true);
  assert.equal(healRes.cooldown, 40.2);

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
    assert.equal(run.layout.portalUnlocked, b === 4, 'Portal must unlock strictly after Boss 5/5');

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

