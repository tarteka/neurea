const list = (text: string) => text.split(' ');

export const UNICODE_EMOJIS = [
  {
    name: 'Caras',
    items: list(
      '😀 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤗 🤭 🤔 🤐 🤨 😐 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🤢 🥵 🥶 🥴 😵 🤯 🥳 😎 🤓 🧐 😕 🙁 😮 😲 😳 🥺 😨 😰 😢 😭 😱 😖 😞 😩 🥱 😤 😡 🤬 😈 💀 💩 🤡 👻 👽 🤖',
    ),
  },
  {
    name: 'Gestos',
    items: list(
      '👍 👎 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🖐️ 👋 🤚 👏 🙌 👐 🤲 🤝 🙏 ✊ 👊 💪 🫶 👀 🧠 🤷 🤦 🙋 🙇',
    ),
  },
  {
    name: 'Corazones y símbolos',
    items: list(
      '❤️ 🧡 💛 💚 💙 💜 🤎 🖤 🤍 💔 💕 💖 ✨ ⭐ 🌟 💫 🔥 💥 💯 ✅ ❌ ❓ ❗ ⚠️ 💤 💬 💡 🔔 📌 🔗 🔒 🎵 🎶 ♻️ 🏳️‍🌈',
    ),
  },
  {
    name: 'Naturaleza',
    items: list(
      '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦉 🐺 🐴 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🐙 🐬 🐳 🌵 🌲 🌳 🌴 🌱 🍀 🍁 🌷 🌹 🌻 🌞 🌙 ☁️ 🌧️ ⛈️ ❄️ 🌈 🌊',
    ),
  },
  {
    name: 'Comida y bebida',
    items: list(
      '🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥝 🍅 🥑 🥕 🌽 🌶️ 🍞 🥐 🧀 🍳 🥓 🍔 🍟 🍕 🌭 🥪 🌮 🥗 🍝 🍜 🍣 🍩 🍪 🎂 🍫 🍿 ☕ 🍵 🍺 🍻 🥂 🍷 🥤',
    ),
  },
  {
    name: 'Actividades y objetos',
    items: list(
      '🎉 🎊 🎁 🎈 🏆 🥇 ⚽ 🏀 🎾 🚴 🏃 🏊 🧗 🎮 🎲 🎨 🎬 🎤 🎧 🎸 📷 💻 ⌨️ 🖥️ 📱 📚 📖 ✏️ 📝 🔧 🔨 🛠️ 🧪 🚀 ✈️ 🚗 🚲 🏠 🏔️ 🏖️ 🗺️ ⏰ 💰',
    ),
  },
];
