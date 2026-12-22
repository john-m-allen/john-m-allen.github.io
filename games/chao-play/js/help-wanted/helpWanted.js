/* Chao Play — Help Wanted Board (ONLY source of Gold!) */
(function (root) {
  'use strict';

  var Catalog = (typeof module !== 'undefined' && module.exports)
    ? require('../data/catalog.js')
    : root.ChaoPlayCatalog;
  var Economy = (typeof module !== 'undefined' && module.exports)
    ? require('../economy/economy.js')
    : root.ChaoPlayEconomy;

  function getJobById(jobId) {
    return Catalog.JOBS.find(function (j) { return j.id === jobId; }) || null;
  }

  function startShift(save, jobId, chaoId, nowMs) {
    if (!save || save.activeJob) return { ok: false, reason: 'busy' };
    var job = getJobById(jobId);
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!job || !chao) return { ok: false, reason: 'invalid' };
    save.activeJob = {
      jobId: job.id,
      chaoId: chao.id,
      startedAtMs: typeof nowMs === 'number' ? nowMs : Date.now(),
      durationSec: job.durationSec || 45,
      completed: false,
    };
    return { ok: true, activeJob: save.activeJob, job: job, chao: chao };
  }

  function getShiftProgress(save, nowMs) {
    if (!save || !save.activeJob) return null;
    var aj = save.activeJob;
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    var elapsedSec = Math.max(0, (now - aj.startedAtMs) / 1000);
    var remaining = aj.completed ? 0 : Math.max(0, aj.durationSec - elapsedSec);
    if (remaining <= 0 && !aj.completed) {
      aj.completed = true;
    }
    var job = getJobById(aj.jobId);
    var chao = save.chao.find(function (c) { return c.id === aj.chaoId; });
    return {
      job: job,
      chao: chao,
      remainingSec: Math.ceil(remaining),
      progress: aj.completed ? 1 : Math.min(1, elapsedSec / aj.durationSec),
      completed: aj.completed,
    };
  }

  // Completing ANY learning exercise instantly finishes an active Help Wanted shift!
  function finishShiftInstantly(save) {
    if (!save || !save.activeJob) return false;
    if (save.activeJob.completed) return false;
    save.activeJob.completed = true;
    return true;
  }

  function claimShiftReward(save, nowMs) {
    var prog = getShiftProgress(save, nowMs);
    if (!prog || !prog.completed || !prog.job || !prog.chao) {
      return { ok: false, reason: 'not_ready' };
    }
    var statId = prog.job.stat;
    var statLevel = (prog.chao.stats[statId] && prog.chao.stats[statId].level) || 1;
    var statGrade = (prog.chao.grades && prog.chao.grades[statId]) || 'C';
    var goldEarned = Economy.computeJobGold(statLevel, statGrade);
    var xpEarned = prog.job.xpReward || 5;
    var xpRes = Economy.addStatXp(prog.chao, statId, xpEarned);
    save.gold = (save.gold || 0) + goldEarned;
    save.activeJob = null;
    return {
      ok: true,
      job: prog.job,
      chao: prog.chao,
      statId: statId,
      xpEarned: xpEarned,
      goldEarned: goldEarned,
      levelUp: xpRes.levelsGained > 0,
      newLevel: xpRes.newLevel,
    };
  }

  // Completing the forced random learning game immediately finishes the job & awards gold + XP!
  function completeJobWithExercise(save, jobId, chaoId) {
    if (!save) return { ok: false, reason: 'invalid' };
    if (!save.activeJob && jobId && chaoId) {
      var st = startShift(save, jobId, chaoId);
      if (!st.ok) return st;
    }
    if (!save.activeJob) return { ok: false, reason: 'no_job' };
    save.activeJob.completed = true;
    return claimShiftReward(save);
  }

  var api = {
    getJobById: getJobById,
    startShift: startShift,
    getShiftProgress: getShiftProgress,
    finishShiftInstantly: finishShiftInstantly,
    claimShiftReward: claimShiftReward,
    completeJobWithExercise: completeJobWithExercise,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayHelpWanted = api;
})(typeof window !== 'undefined' ? window : globalThis);
