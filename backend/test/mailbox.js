import net from "node:net";

/** A mail server that keeps what it receives, so tests can read the codes people are sent. */
export async function openMailbox() {
  const mails = [];
  let refuse = false;
  const server = net.createServer((socket) => {
    let to = [];
    let body = null;
    let rest = "";
    const say = (line) => socket.write(`${line}\r\n`);
    say("220 mailbox");
    socket.on("error", () => {});
    socket.on("data", (chunk) => {
      rest += chunk;
      for (let end; (end = rest.indexOf("\r\n")) >= 0; ) {
        const line = rest.slice(0, end);
        rest = rest.slice(end + 2);
        if (body) {
          if (line !== ".") body.push(line);
          else {
            mails.push(read(to, body.join("\r\n")));
            [to, body] = [[], null];
            say("250 kept");
          }
        } else if (/^(EHLO|HELO|MAIL|RSET)/i.test(line)) say("250 ok");
        else if (/^RCPT/i.test(line)) {
          if (refuse) say(`550 no such person: ${line.match(/<(.*)>/)[1]}`);
          else {
            to.push(line.match(/<(.*)>/)[1]);
            say("250 ok");
          }
        } else if (/^DATA/i.test(line)) {
          body = [];
          say("354 go on");
        } else if (/^QUIT/i.test(line)) socket.end("221 bye\r\n");
        else say("500 what");
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    url: `smtp://127.0.0.1:${server.address().port}`,
    mails,
    refuse: (on) => (refuse = on),
    to: (address) => mails.filter((mail) => mail.to.includes(address)),
    /** The newest code sent to an address. Some mails leave after the answer, so this waits for them. */
    async code(address, count = 1) {
      for (let tries = 0; tries < 200; tries++) {
        const found = mails.filter((mail) => mail.to.includes(address));
        if (found.length >= count) return found.at(-1).subject.match(/\d{6}/)[0];
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      throw new Error(`no mail number ${count} for ${address}`);
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

const words = (text) =>
  text.replace(/\?=\s+=\?/g, "?==?").replace(/=\?UTF-8\?([BQ])\?(.*?)\?=/gi, (whole, kind, value) =>
    kind.toUpperCase() === "B"
      ? Buffer.from(value, "base64").toString()
      : Buffer.from(value.replace(/_/g, " ").replace(/=([\dA-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))), "latin1").toString(),
  );

function read(to, raw) {
  const head = raw.slice(0, raw.indexOf("\r\n\r\n")).replace(/\r\n[ \t]+/g, " ");
  const field = (name) => words(head.match(new RegExp(`^${name}: (.*)$`, "im"))?.[1] ?? "");
  return { to, subject: field("Subject"), from: field("From"), raw };
}
