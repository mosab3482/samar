import { readFile } from "node:fs/promises";
import Conversation from "../models/Conversation.js";
import Friendship from "../models/Friendship.js";
import Message from "../models/Message.js";
import Status from "../models/Status.js";
import { pairKey } from "../utils/ids.js";
import { saveFile } from "./files.js";
import { STATUS_LIFETIME_MS } from "./statuses.js";

/** The people in the sample conversations. Layla is the one you sign in as. */
export const CAST = {
  layla: { fullName: "ليلى حسن", bio: "قهوة وكتاب" },
  omar: { fullName: "عمر خالد", bio: "أصوّر المدينة ليلاً" },
  nour: { fullName: "نور الدين", bio: "" },
  maya: { fullName: "Maya Brooks", bio: "Learning Arabic, slowly" },
  sami: { fullName: "سامي عادل", bio: "" },
};

/** A drawing made for this project. */
const ROOF = new URL("../assets/roof.webp", import.meta.url);

export const minutesAgo = (n) => new Date(Date.now() - n * 60_000);

const befriend = (a, b, status = "accepted") => Friendship.create({ requester: a._id, recipient: b._id, status });

/** Each line is [author, minutes ago, text, extra fields]. */
async function fill(conversation, lines) {
  const saved = [];
  for (const [author, ago, content, extra = {}] of lines) {
    const { replyToLine, ...fields } = extra;
    const createdAt = minutesAgo(ago);
    saved.push(
      await Message.create({
        conversation: conversation._id, sender: author._id, content, createdAt, updatedAt: createdAt,
        ...(replyToLine !== undefined && { replyTo: saved[replyToLine]._id }), ...fields,
      }),
    );
  }
  if (saved.length) conversation.lastActivityAt = saved.at(-1).createdAt;
  for (const member of conversation.members) {
    member.readAt = saved.filter((message) => message.sender.equals(member.user)).at(-1)?.createdAt ?? null;
  }
  await conversation.save();
  return saved;
}

async function direct(a, b, lines = []) {
  await befriend(a, b);
  const conversation = await Conversation.create({
    type: "direct", directKey: pairKey(a._id, b._id), members: [{ user: a._id }, { user: b._id }],
    lastActivityAt: minutesAgo(2000),
  });
  return fill(conversation, lines);
}

async function post(owner, ago, fields) {
  const createdAt = minutesAgo(ago);
  await Status.create({ owner: owner._id, kind: "text", createdAt, expiresAt: new Date(+createdAt + STATUS_LIFETIME_MS), ...fields });
}

/** Gives five existing users friendships and their chats, a group and a request that waits for an answer. */
export async function tellStory({ layla, omar, nour, maya, sami }) {
  const reaction = (user, emoji) => ({ reactions: [{ user: user._id, emoji }] });

  await direct(layla, omar, [
    [omar, 1530, "وصلت الصور من رحلة الجبل؟"],
    [layla, 1522, "وصلت، والأخيرة عند الغروب أجملها ❤️", reaction(omar, "❤️")],
    [omar, 1519, "طبعتها بحجم كبير، تستاهل"],
    [layla, 64, "نلتقي الليلة؟ الجو صار بارداً أخيراً"],
    [omar, 58, "أكيد. عند نور الساعة ثمانية ونصف", reaction(layla, "👍")],
    [layla, 55, "أجيب معي الشاي", { replyToLine: 4 }],
    [omar, 6, "وأنا على الكنافة"],
    [omar, 5, "لا تتأخرين 😄"],
  ]);
  await direct(maya, layla, [
    [maya, 300, "How do I say “see you tonight”?"],
    [layla, 296, "أشوفك الليلة"],
    [maya, 291, "أشوفك الليلة! Did I get it right?"],
    [layla, 290, "Perfect 👏"],
  ]);
  await direct(layla, nour);
  await direct(omar, nour);
  await direct(omar, maya);
  await befriend(sami, layla, "pending");

  const gathering = await Conversation.create({
    type: "group", name: "سهرة الخميس", description: "المكان عند نور، والشاي على ليلى",
    members: [{ user: nour._id, role: "admin" }, { user: layla._id }, { user: omar._id }, { user: maya._id }],
  });
  const lines = await fill(gathering, [
    [nour, 200, "", { type: "system", system: { event: "created", value: "سهرة الخميس" } }],
    [nour, 198, "السطح جاهز، والفوانيس معلّقة 🏮"],
    [maya, 190, "I'm bringing the board game!"],
    [omar, 184, "من يعرف طريقة تشغيل الموقد؟"],
    [nour, 180, "أنا، بس لا تلمسه قبل ما أوصل", { replyToLine: 3 }],
    [layla, 40, "عدد الحاضرين كم؟"],
    [nour, 22, "أربعة حتى الآن، وسامي يمكن يلحق"],
  ]);
  gathering.pinnedMessages = [lines[1]._id];
  await gathering.save();

  await post(nour, 215, { text: "السطح جاهز. من يجيب الورق؟", style: "night" });
  const { id: file } = await saveFile(await readFile(ROOF), { name: "status", mime: "image/webp", usage: "status", owner: nour._id });
  await post(nour, 30, { kind: "image", text: "رسمتها وأنا أنتظركم", file, width: 1080, height: 1440 });
  await post(omar, 95, { text: "أجمل ضوء اليوم كان قبل الغروب بعشر دقائق", style: "dusk" });
  await post(maya, 260, { text: "New word today: سمر, a night spent talking with friends", style: "clay" });
}
