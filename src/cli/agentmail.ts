/**
 * AgentMail：给这个机器人一个自己的邮箱。npm run agentmail -- <命令>。
 *
 *   inbox                                                 建（或取回）收件箱，打印地址
 *   send --to <地址> --subject <标题> --text <正文>       从这个收件箱发信
 *   reply --message-id <id> --text <正文>                 在原信那串邮件里回信
 *   listen [--reply <自动回信>]                           WebSocket 收信（同一个 eventId 只处理一次）；给了 --reply 就用同一串邮件回过去
 *
 * 都认 --inbox <地址>（默认用 ensure 出来的那个）。API key 和 webhook secret 只从环境变量读
 * （AGENTMAIL_API_KEY、AGENTMAIL_WEBHOOK_SECRET），不写进任何文件。
 */
import { createAgentMailClient, ensureInbox, listenForReplies, replyToEmail, sendEmail } from "../channels/agentmail/index.js";

const argv = process.argv.slice(2);
const cmd = argv[0] ?? "inbox";
const opt = (n: string): string | undefined => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : undefined;
};

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

async function main(): Promise<void> {
  if (cmd === "help" || cmd === "--help") {
    console.log("inbox | send --to <addr> --subject <s> --text <t> | reply --message-id <id> --text <t> | listen [--reply <t>]");
    return;
  }
  const client = createAgentMailClient();
  // 幂等：这个 clientId 第一次建，之后每次都返回同一个收件箱
  const inbox = await ensureInbox(client);
  if (cmd === "inbox") {
    console.log(`inbox: ${inbox.email}`);
    return;
  }
  const inboxId = opt("inbox") ?? inbox.inboxId;
  if (cmd === "send") {
    const to = opt("to") ?? die("--to is required");
    const text = opt("text") ?? die("--text is required");
    const sent = await sendEmail(client, { inboxId, to, subject: opt("subject") ?? "Hello from anymodel bot", text });
    console.log(`sent ${sent.messageId} from ${inbox.email}`);
    return;
  }
  if (cmd === "reply") {
    const messageId = opt("message-id") ?? die("--message-id is required");
    const text = opt("text") ?? die("--text is required");
    const sent = await replyToEmail(client, inboxId, messageId, text);
    console.log(`replied ${sent.messageId}`);
    return;
  }
  if (cmd !== "listen") die(`unknown command: ${cmd}`);

  // 收信：WebSocket，不用公网地址；--reply 时用同一串邮件回过去（机器人在这里接上自己的回答）
  const answer = opt("reply");
  const close = await listenForReplies(client, inboxId, {
    onState: (state, detail) => console.log(detail ? `${state}: ${detail}` : state),
    onError: (e) => console.error(`error: ${e.message}`),
    onReply: (inbound) => {
      console.log(`\nfrom: ${inbound.from}\nsubject: ${inbound.subject}\n\n${inbound.text}\n`);
      if (!answer) return;
      void replyToEmail(client, inbound.inboxId, inbound.messageId, answer).then(
        (sent) => console.log(`replied ${sent.messageId}`),
        (e) => console.error(`reply failed: ${(e as Error).message}`),
      );
    },
  });
  console.log(`listening on ${inbox.email}`);
  const stop = () => {
    close();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

main().catch((e) => die((e as Error).message));