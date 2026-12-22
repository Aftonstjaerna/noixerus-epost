// Kö med prioritet. Varje konto har en kö per anslutning och kör ett jobb i taget,
// men ett viktigt jobb (öppna ett brev) går före bakgrundsjobb (förhämtning, indexering).
export const PRIO = { open: 9, action: 7, sync: 5, bodies: 2, prefetch: 1, index: 0 };

export class Lane {
  constructor() { this.jobs = []; this.busy = false; }

  // Returnerar jobbet: {promise, prio, started}. prio får höjas så länge det inte startat.
  add(fn, prio = PRIO.sync) {
    const job = { fn, prio, started: false };
    job.promise = new Promise((res, rej) => { job.res = res; job.rej = rej; });
    this.jobs.push(job);
    this._pump();
    return job;
  }

  run(fn, prio) { return this.add(fn, prio).promise; }

  async _pump() {
    if (this.busy) return;
    this.busy = true;
    while (this.jobs.length) {
      let best = 0;
      for (let i = 1; i < this.jobs.length; i++) if (this.jobs[i].prio > this.jobs[best].prio) best = i;
      const job = this.jobs.splice(best, 1)[0];
      job.started = true;
      try { job.res(await job.fn()); } catch (e) { job.rej(e); }
    }
    this.busy = false;
  }
}
