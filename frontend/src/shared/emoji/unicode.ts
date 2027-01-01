import { t } from '../i18n';
const list = (text: string) => text.split(' ');

export const UNICODE_EMOJIS = [
  {
    name: t('emoji.faces'),
    items: list(
      '😀 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤗 🤭 🤔 🤐 🤨 😐 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🤢 🥵 🥶 🥴 😵 🤯 🥳 😎 🤓 🧐 😕 🙁 😮 😲 😳 🥺 😨 😰 😢 😭 😱 😖 😞 😩 🥱 😤 😡 🤬 😈 💀 💩 🤡 👻 👽 🤖',
    ),
  },
  {
    name: t('emoji.gestures'),
    items: list(
      '👍 👎 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🖐️ 👋 🤚 👏 🙌 👐 🤲 🤝 🙏 ✊ 👊 💪 🫶 👀 🧠 🤷 🤦 🙋 🙇',
    ),
  },
  {
    name: t('emoji.symbols'),
    items: list(
      '❤️ 🧡 💛 💚 💙 💜 🤎 🖤 🤍 💔 💕 💖 ✨ ⭐ 🌟 💫 🔥 💥 💯 ✅ ❌ ❓ ❗ ⚠️ 💤 💬 💡 🔔 📌 🔗 🔒 🎵 🎶 ♻️ 🏳️‍🌈',
    ),
  },
  {
    name: t('emoji.nature'),
    items: list(
      '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦉 🐺 🐴 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🐙 🐬 🐳 🌵 🌲 🌳 🌴 🌱 🍀 🍁 🌷 🌹 🌻 🌞 🌙 ☁️ 🌧️ ⛈️ ❄️ 🌈 🌊',
    ),
  },
  {
    name: t('emoji.food'),
    items: list(
      '🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥝 🍅 🥑 🥕 🌽 🌶️ 🍞 🥐 🧀 🍳 🥓 🍔 🍟 🍕 🌭 🥪 🌮 🥗 🍝 🍜 🍣 🍩 🍪 🎂 🍫 🍿 ☕ 🍵 🍺 🍻 🥂 🍷 🥤',
    ),
  },
  {
    name: t('emoji.objects'),
    items: list(
      '🎉 🎊 🎁 🎈 🏆 🥇 ⚽ 🏀 🎾 🚴 🏃 🏊 🧗 🎮 🎲 🎨 🎬 🎤 🎧 🎸 📷 💻 ⌨️ 🖥️ 📱 📚 📖 ✏️ 📝 🔧 🔨 🛠️ 🧪 🚀 ✈️ 🚗 🚲 🏠 🏔️ 🏖️ 🗺️ ⏰ 💰',
    ),
  },
];
