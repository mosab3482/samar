import type { Key } from "../i18n";

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

const split = (text: string) => text.split(" ");
export const EMOJI_SETS: [Key, string[]][] = [
  ["emojiFaces", split("😀 😄 😁 😅 😂 🤣 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 🤗 🤭 🤫 🤔 🫡 🤐 😐 😏 🙄 😬 😌 😔 😴 🤒 🤧 🥵 🥶 🤯 🥳 😎 🤓 😕 😟 😮 😳 🥺 😢 😭 😱 😤 😡 💀 🤡 👻 🙈")],
  ["emojiGestures", split("👍 👎 👌 🤌 ✌️ 🤞 🤝 👏 🙌 🫶 🙏 💪 👋 ✋ 👆 👇 👉 👈 🤲 ✍️ ❤️ 🧡 💛 💚 💙 🤎 🖤 🤍 💔 ❤️‍🔥 💯 ✨ 🔥 ⭐ 🎉 ✅ ❌ ❓ ❗ 💤")],
  ["emojiLife", split("☕ 🍵 🫖 🥐 🍰 🍕 🍔 🥙 🍉 🍇 🌙 ☀️ 🌧️ ❄️ 🌊 🌹 🌴 🐈 🐪 🕊️ ⚽ 🎮 🎲 🎧 🎵 🎬 📷 📚 💻 📱 💡 🏮 🎁 🎂 🚗 ✈️ 🏠 🕌 🏖️ 🏔️ ⏰ 📍 💰 🔑")],
];
