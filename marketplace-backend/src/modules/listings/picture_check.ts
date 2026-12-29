import { ChildProcess, fork } from 'node:child_process';
import path from 'node:path';

export interface PictureScores {
  /** One nudity score from each of two models. */
  nudity: number[];
  gun: number;
}

export interface PictureFinding {
  /** Certain enough to reject; otherwise an admin should look. */
  certain: boolean;
  reason: string;
}

/**
 * The limits were chosen on 600 public photos. One nudity model alone flags
 * ordinary pictures too often, so rejecting needs both to agree.
 */
export function judgePicture(scores: PictureScores): PictureFinding | null {
  const lowest = Math.min(...scores.nudity);
  const highest = Math.max(...scores.nudity);
  if (lowest > 0.7) return { certain: true, reason: 'Picture shows nudity' };
  if (scores.gun > 0.5) return { certain: true, reason: 'Picture shows a gun' };
  if (lowest > 0.4 || highest > 0.9) {
    return { certain: false, reason: 'Picture may show nudity' };
  }
  if (scores.gun > 0.15) {
    return { certain: false, reason: 'Picture may show a gun' };
  }
  return null;
}

export type CheckPicture = (url: string) => Promise<PictureFinding | null>;

const WORKER = path.resolve(__dirname, '../../../models/picture_check.cjs');
const DOWNLOAD_TIMEOUT_MS = 30_000;
const CHECK_TIMEOUT_MS = 90_000;
/** Frees the memory of the models when there is nothing to check. */
const IDLE_MS = 60_000;
const MAX_REMEMBERED = 5_000;

type Reply = { id: number; scores?: PictureScores; error?: string };

/** Checks one picture at a time in a child process that starts when needed. */
export class PictureChecker {
  private child: ChildProcess | null = null;
  private idleTimer: NodeJS.Timeout | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private nextId = 1;
  /** A stored picture never changes, so each needs only one check. */
  private readonly known = new Map<string, PictureFinding | null>();

  check: CheckPicture = (url) => {
    const run = this.queue.then(() => this.checkNow(url));
    this.queue = run.catch(() => undefined);
    return run;
  };

  stop(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    this.child?.kill();
    this.child = null;
  }

  private async checkNow(url: string): Promise<PictureFinding | null> {
    const known = this.known.get(url);
    if (known !== undefined) return known;

    const res = await fetch(url, {
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Picture download failed (${res.status})`);
    const finding = judgePicture(
      await this.score(Buffer.from(await res.arrayBuffer())),
    );

    if (this.known.size >= MAX_REMEMBERED) this.known.clear();
    this.known.set(url, finding);
    return finding;
  }

  private score(picture: Buffer): Promise<PictureScores> {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    const child = (this.child ??= fork(WORKER, [], {
      serialization: 'advanced',
      execArgv: ['--max-old-space-size=128'],
      // It needs nothing from the server's settings, so no keys are passed on.
      env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH },
    }));
    const id = this.nextId++;

    return new Promise<PictureScores>((resolve, reject) => {
      const finish = (error: Error | null, scores?: PictureScores) => {
        clearTimeout(timeout);
        child.off('message', onMessage);
        child.off('exit', onExit);
        child.off('error', onError);
        if (scores) resolve(scores);
        else reject(error ?? new Error('Picture check gave no result'));
        this.idleTimer = setTimeout(() => this.stop(), IDLE_MS);
        this.idleTimer.unref();
      };
      const onMessage = (reply: Reply) => {
        if (reply.id !== id) return;
        finish(reply.error ? new Error(reply.error) : null, reply.scores);
      };
      const onExit = () => {
        if (this.child === child) this.child = null;
        finish(new Error('Picture check stopped unexpectedly'));
      };
      const onError = (err: Error) => {
        if (this.child === child) this.child = null;
        finish(err);
      };
      const timeout = setTimeout(() => {
        this.stop();
        finish(new Error('Picture check took too long'));
      }, CHECK_TIMEOUT_MS);
      child.on('message', onMessage);
      child.on('exit', onExit);
      child.on('error', onError);
      child.send({ id, picture }, (err) => {
        if (err) onError(err);
      });
    });
  }
}
