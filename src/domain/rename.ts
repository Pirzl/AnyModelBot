/**
 * 改名：Windows 上杀毒软件（Defender、McAfee）会短暂占用刚写好的临时文件或目录，改名会报 EPERM。
 * 目录（解压出来的界面包、技能）比单个文件扫得久，所以按 attempts 给足时间。
 * 不是占用类的错误直接抛；最终失败时清掉临时路径再抛，不留半截文件。
 */
import fs from "node:fs";

export function renameWithRetry(from: string, to: string, attempts = 20): void {
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      const busy = code === "EPERM" || code === "EACCES" || code === "EBUSY";
      if (!busy || attempt >= attempts) {
        fs.rmSync(from, { recursive: true, force: true });
        throw e;
      }
      sleepSync(100);
    }
  }
}

/** 同步等待（保存是同步流程，没有异步上下文） */
function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
