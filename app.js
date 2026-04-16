const STORAGE_KEY = "orbit-ai-demo-state";
const MAX_IMAGE_VARIANTS = 4;
const MODE_DETAILS = {
  chat: {
    label: "Chat",
    placeholder: "Ask anything, plan a feature, or refine an idea...",
    sendLabel: "Send",
  },
  image: {
    label: "Image Lab",
    placeholder: "Describe the image you want to create...",
    sendLabel: "Imagine",
  },
  research: {
    label: "Deep Dive",
    placeholder: "Explore a topic, compare options, or map a strategy...",
    sendLabel: "Explore",
  },
};

const state = {
  chats: [],
  activeChatId: null,
  activeMode: "chat",
  pendingAttachments: [],
};

const elements = {
  newChatButton: document.getElementById("newChatButton"),
  conversationList: document.getElementById("conversationList"),
  chatCount: document.getElementById("chatCount"),
  activeModeBadge: document.getElementById("activeModeBadge"),
  workspaceTitle: document.getElementById("workspaceTitle"),
  messageCountBadge: document.getElementById("messageCountBadge"),
  totalChatsMetric: document.getElementById("totalChatsMetric"),
  totalImagesMetric: document.getElementById("totalImagesMetric"),
  currentModeMetric: document.getElementById("currentModeMetric"),
  emptyState: document.getElementById("emptyState"),
  messageStream: document.getElementById("messageStream"),
  composerForm: document.getElementById("composerForm"),
  promptInput: document.getElementById("promptInput"),
  sendButton: document.getElementById("sendButton"),
  attachmentInput: document.getElementById("attachmentInput"),
  attachmentStrip: document.getElementById("attachmentStrip"),
  modeCards: Array.from(document.querySelectorAll(".mode-card")),
  modePills: Array.from(document.querySelectorAll(".mode-pill")),
};

function init() {
  loadState();
  bindEvents();
  syncModeUI();
  renderConversationList();
  renderActiveChat();
  renderAttachmentStrip();
  autoGrowTextarea();
}

function bindEvents() {
  elements.newChatButton.addEventListener("click", () => {
    createChat(true);
  });

  elements.composerForm.addEventListener("submit", handlePromptSubmit);
  elements.promptInput.addEventListener("input", autoGrowTextarea);

  elements.attachmentInput.addEventListener("change", async (event) => {
    const files = Array.from(event.target.files || []);

    if (!files.length) {
      return;
    }

    const prepared = await Promise.all(files.map(fileToAttachment));
    state.pendingAttachments.push(...prepared);
    renderAttachmentStrip();
    elements.attachmentInput.value = "";
  });

  elements.attachmentStrip.addEventListener("click", (event) => {
    const removeButton = event.target.closest("[data-remove-attachment]");

    if (!removeButton) {
      return;
    }

    const attachmentId = removeButton.getAttribute("data-remove-attachment");
    state.pendingAttachments = state.pendingAttachments.filter((item) => item.id !== attachmentId);
    renderAttachmentStrip();
  });

  elements.conversationList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-chat-id]");

    if (!button) {
      return;
    }

    state.activeChatId = button.getAttribute("data-chat-id");
    renderConversationList();
    renderActiveChat();
    saveState();
  });

  [...elements.modeCards, ...elements.modePills].forEach((button) => {
    button.addEventListener("click", () => {
      const nextMode = button.getAttribute("data-mode");
      setActiveMode(nextMode);
    });
  });
}

function loadState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (!stored) {
      createChat(false);
      return;
    }

    const parsed = JSON.parse(stored);
    state.chats = Array.isArray(parsed.chats) ? parsed.chats : [];
    state.activeChatId = parsed.activeChatId || state.chats[0]?.id || null;
    state.activeMode = MODE_DETAILS[parsed.activeMode] ? parsed.activeMode : "chat";

    if (!state.chats.length) {
      createChat(false);
    }
  } catch (error) {
    console.error("Could not load saved state.", error);
    createChat(false);
  }
}

function saveState() {
  const snapshot = {
    activeChatId: state.activeChatId,
    activeMode: state.activeMode,
    chats: state.chats.map((chat) => ({
      ...chat,
      messages: chat.messages.map((message) => ({
        ...message,
        attachments: (message.attachments || []).map((attachment) => ({
          id: attachment.id,
          name: attachment.name,
          type: attachment.type,
          dataUrl: attachment.type === "generated" ? attachment.dataUrl : "",
          caption: attachment.caption || "",
        })),
      })),
    })),
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch (error) {
    console.warn("Could not save state to localStorage.", error);
  }
}

function createChat(focusComposer) {
  const chat = {
    id: createId(),
    title: "New conversation",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [
      {
        id: createId(),
        role: "assistant",
        mode: "chat",
        createdAt: new Date().toISOString(),
        text: "I am ready. Ask for a plan, a design direction, or an image concept and I will shape the conversation like an AI workspace.",
        attachments: [],
      },
    ],
  };

  state.chats.unshift(chat);
  state.activeChatId = chat.id;
  state.pendingAttachments = [];
  saveState();
  renderConversationList();
  renderActiveChat();
  renderAttachmentStrip();

  if (focusComposer) {
    elements.promptInput.focus();
  }
}

function setActiveMode(mode) {
  if (!MODE_DETAILS[mode]) {
    return;
  }

  state.activeMode = mode;
  syncModeUI();
  saveState();
}

function syncModeUI() {
  const detail = MODE_DETAILS[state.activeMode];
  elements.activeModeBadge.textContent = detail.label;
  elements.currentModeMetric.textContent = detail.label;
  elements.promptInput.placeholder = detail.placeholder;
  elements.sendButton.textContent = detail.sendLabel;

  [...elements.modeCards, ...elements.modePills].forEach((button) => {
    const isActive = button.getAttribute("data-mode") === state.activeMode;
    button.classList.toggle("active", isActive);
  });
}

function getActiveChat() {
  return state.chats.find((chat) => chat.id === state.activeChatId) || null;
}

function handlePromptSubmit(event) {
  event.preventDefault();

  const prompt = elements.promptInput.value.trim();
  const chat = getActiveChat();
  const submittedMode = state.activeMode;

  if (!chat || (!prompt && !state.pendingAttachments.length)) {
    return;
  }

  const userMessage = {
    id: createId(),
    role: "user",
    mode: state.activeMode,
    createdAt: new Date().toISOString(),
    text: prompt || "Shared image attachments",
    attachments: state.pendingAttachments.map((attachment) => ({ ...attachment })),
  };

  chat.messages.push(userMessage);
  chat.title = createChatTitle(chat, prompt);
  chat.updatedAt = new Date().toISOString();
  state.pendingAttachments = [];

  elements.promptInput.value = "";
  renderAttachmentStrip();
  autoGrowTextarea();

  const typingMessage = {
    id: createId(),
    role: "assistant",
    mode: state.activeMode,
    createdAt: new Date().toISOString(),
    text: "",
    typing: true,
    attachments: [],
  };

  chat.messages.push(typingMessage);
  saveState();
  renderConversationList();
  renderActiveChat();

  const submittedChatId = chat.id;

  window.setTimeout(() => {
    const currentChat = state.chats.find((entry) => entry.id === submittedChatId);

    if (!currentChat) {
      return;
    }

    const typingIndex = currentChat.messages.findIndex((message) => message.id === typingMessage.id);

    if (typingIndex >= 0) {
      currentChat.messages.splice(typingIndex, 1);
    }

    currentChat.messages.push(buildAssistantMessage(prompt, submittedMode, userMessage.attachments));
    currentChat.updatedAt = new Date().toISOString();
    saveState();
    renderConversationList();
    renderActiveChat();
  }, 700);
}

function buildAssistantMessage(prompt, mode, attachments) {
  if (mode === "image") {
    const generated = Array.from({ length: MAX_IMAGE_VARIANTS }, (_, index) =>
      createGeneratedImage(prompt || "Untitled concept", index)
    );

    return {
      id: createId(),
      role: "assistant",
      mode,
      createdAt: new Date().toISOString(),
      text: [
        `Created ${generated.length} concept images for "${prompt || "your prompt"}".`,
        "- Variation 1 pushes a cinematic lighting direction.",
        "- Variation 2 leans cleaner and more editorial.",
        "- Variation 3 adds atmosphere and depth.",
        "- Variation 4 simplifies shapes for a product-friendly style.",
      ].join("\n"),
      attachments: generated.map((item) => ({
        id: item.id,
        name: item.label,
        type: "generated",
        dataUrl: item.dataUrl,
        caption: item.caption,
      })),
    };
  }

  if (mode === "research") {
    return {
      id: createId(),
      role: "assistant",
      mode,
      createdAt: new Date().toISOString(),
      text: buildResearchReply(prompt, attachments),
      attachments: [],
    };
  }

  return {
    id: createId(),
    role: "assistant",
    mode,
    createdAt: new Date().toISOString(),
    text: buildChatReply(prompt, attachments),
    attachments: [],
  };
}

function buildChatReply(prompt, attachments) {
  const lower = prompt.toLowerCase();
  const attachmentLine = attachments.length
    ? `\n\n- I also noticed ${attachments.length} attached image${attachments.length === 1 ? "" : "s"}, so this could be extended into a multimodal workflow.`
    : "";

  if (lower.includes("app")) {
    return [
      `Here is a strong direction for "${prompt}".`,
      "- Start with a clear home screen that explains the value in one sentence.",
      "- Add one main action users can complete quickly, then expand into secondary tools.",
      "- Keep the interface conversational so the product feels guided instead of overwhelming.",
      "- If you want, this can become a real API-connected AI assistant next.",
    ].join("\n") + attachmentLine;
  }

  if (lower.includes("code") || lower.includes("website") || lower.includes("portfolio")) {
    return [
      `A fast build path for "${prompt}" would be:`,
      "- Define the hero message and the main user action first.",
      "- Build one polished screen before adding extra flows.",
      "- Keep components reusable so future features slot in cleanly.",
      "- Add saved state early so the app already feels real.",
    ].join("\n") + attachmentLine;
  }

  return [
    `Here is a useful first answer for "${prompt}".`,
    "- Frame the goal in plain language so the UI has a clear job to do.",
    "- Pick one standout interaction that makes the app memorable.",
    "- Use a focused layout, then layer in visual richness and motion.",
    "- End with one obvious next step the user can take immediately.",
  ].join("\n") + attachmentLine;
}

function buildResearchReply(prompt, attachments) {
  const focus = prompt || "this topic";
  const attachmentLine = attachments.length
    ? `\n- Input assets: ${attachments.length} attachment${attachments.length === 1 ? "" : "s"} could be referenced while comparing directions.`
    : "";

  return [
    `Research map for "${focus}":`,
    "- Core question: what problem matters most, and who feels it first?",
    "- Market angle: identify what existing tools do well and where they feel generic.",
    "- Product angle: define the smallest useful version worth shipping.",
    "- Messaging angle: describe the result users get, not just the feature list.",
    "- Next move: turn the best angle into a homepage, product brief, or prototype.",
  ].join("\n") + attachmentLine;
}

function createGeneratedImage(prompt, index) {
  const labels = ["Cinematic", "Editorial", "Atmospheric", "Minimal"];
  const palettes = [
    ["#6ed8b4", "#244b8f", "#08111f"],
    ["#ffd39a", "#ff8f8f", "#28163a"],
    ["#7aa8ff", "#b6f2df", "#101a33"],
    ["#f5ead7", "#7ed3c8", "#1b243d"],
  ];
  const palette = palettes[index % palettes.length];
  const cleanPrompt = escapeHtml(prompt || "Untitled concept");
  const label = labels[index % labels.length];
  const seed = hashValue(`${prompt}-${index}`);
  const orbitX = 130 + (seed % 150);
  const orbitY = 90 + ((seed >> 3) % 160);
  const orbitRadius = 60 + ((seed >> 2) % 42);

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 700">
      <defs>
        <linearGradient id="bg-${index}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${palette[0]}"/>
          <stop offset="52%" stop-color="${palette[1]}"/>
          <stop offset="100%" stop-color="${palette[2]}"/>
        </linearGradient>
      </defs>
      <rect width="700" height="700" fill="url(#bg-${index})"/>
      <circle cx="${orbitX}" cy="${orbitY}" r="${orbitRadius}" fill="rgba(255,255,255,0.18)"/>
      <circle cx="${orbitX + 210}" cy="${orbitY + 190}" r="${orbitRadius * 0.8}" fill="rgba(255,255,255,0.12)"/>
      <path d="M0 530 C 140 420, 260 640, 430 520 S 650 380, 700 470 L 700 700 L 0 700 Z" fill="rgba(7,10,20,0.42)"/>
      <rect x="42" y="42" width="616" height="616" rx="42" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="2"/>
      <text x="62" y="110" fill="white" font-family="Trebuchet MS, Segoe UI, sans-serif" font-size="34" letter-spacing="4">${label.toUpperCase()}</text>
      <text x="62" y="570" fill="white" font-family="Georgia, Palatino Linotype, serif" font-size="44">${cleanPrompt.slice(0, 24)}</text>
      <text x="62" y="620" fill="rgba(255,255,255,0.86)" font-family="Trebuchet MS, Segoe UI, sans-serif" font-size="22">Prompt-built concept frame</text>
    </svg>
  `;

  return {
    id: createId(),
    label,
    caption: `${label} direction for ${prompt || "your prompt"}`,
    dataUrl: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
  };
}

function renderConversationList() {
  const activeChat = getActiveChat();
  elements.conversationList.innerHTML = state.chats
    .map((chat) => {
      const isActive = activeChat && chat.id === activeChat.id;
      const latestMessage = chat.messages[chat.messages.length - 1];
      const messageCount = chat.messages.filter((message) => !message.typing).length;

      return `
        <button class="conversation-button ${isActive ? "active" : ""}" type="button" data-chat-id="${chat.id}">
          <span class="conversation-title">${escapeHtml(chat.title)}</span>
          <div class="conversation-meta">
            <span>${messageCount} message${messageCount === 1 ? "" : "s"}</span>
            <span>${formatTimestamp(latestMessage?.createdAt || chat.updatedAt)}</span>
          </div>
        </button>
      `;
    })
    .join("");

  elements.chatCount.textContent = `${state.chats.length}`;
  elements.totalChatsMetric.textContent = `${state.chats.length}`;
}

function renderActiveChat() {
  const chat = getActiveChat();

  if (!chat) {
    elements.workspaceTitle.textContent = "Start a conversation";
    elements.messageCountBadge.textContent = "0 messages";
    elements.emptyState.hidden = false;
    elements.messageStream.hidden = true;
    return;
  }

  elements.workspaceTitle.textContent = chat.title;

  const visibleMessages = chat.messages.filter((message) => !message.typing);
  elements.messageCountBadge.textContent = `${visibleMessages.length} message${visibleMessages.length === 1 ? "" : "s"}`;
  elements.totalImagesMetric.textContent = `${countGeneratedImages()}`;

  const hasMessages = chat.messages.length > 0;
  elements.emptyState.hidden = hasMessages;
  elements.messageStream.hidden = !hasMessages;

  const stack = document.createElement("div");
  stack.className = "message-stack";

  chat.messages.forEach((message) => {
    stack.appendChild(renderMessage(message));
  });

  elements.messageStream.replaceChildren(stack);
  elements.messageStream.scrollTop = elements.messageStream.scrollHeight;
}

function renderMessage(message) {
  const row = document.createElement("article");
  row.className = `message-row ${message.role}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = message.role === "assistant" ? "AI" : "You";

  const card = document.createElement("div");
  card.className = "message-card";

  const meta = document.createElement("div");
  meta.className = "message-meta";
  meta.innerHTML = `
    <span>${message.role === "assistant" ? MODE_DETAILS[message.mode || "chat"].label : "User"}</span>
    <span>${formatTimestamp(message.createdAt)}</span>
  `;

  const body = document.createElement("div");
  body.className = "message-body";

  if (message.typing) {
    body.innerHTML = `
      <div class="typing-dot-group" aria-label="Generating response">
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
      </div>
    `;
  } else {
    body.innerHTML = formatRichText(message.text);
  }

  card.append(meta, body);

  if (message.attachments?.length) {
    const generated = message.attachments.filter((attachment) => attachment.type === "generated");
    const uploads = message.attachments.filter((attachment) => attachment.type !== "generated");

    if (generated.length) {
      const grid = document.createElement("div");
      grid.className = "generated-grid";

      generated.forEach((attachment) => {
        const tile = document.createElement("figure");
        tile.className = "generated-card";
        tile.innerHTML = `
          <img src="${attachment.dataUrl}" alt="${escapeHtml(attachment.caption || attachment.name)}">
          <figcaption class="generated-caption">
            <strong>${escapeHtml(attachment.name)}</strong>
            <small>${escapeHtml(attachment.caption || "Generated concept image")}</small>
          </figcaption>
        `;
        grid.appendChild(tile);
      });

      card.appendChild(grid);
    }

    if (uploads.length) {
      const gallery = document.createElement("div");
      gallery.className = "attachment-gallery";

      uploads.forEach((attachment) => {
        if (attachment.dataUrl) {
          const image = document.createElement("img");
          image.src = attachment.dataUrl;
          image.alt = attachment.name;
          gallery.appendChild(image);
        } else {
          const chip = document.createElement("div");
          chip.className = "attachment-chip";
          chip.innerHTML = `
            <div class="attachment-copy">
              <strong>${escapeHtml(attachment.name)}</strong>
              <span class="attachment-name">Image attachment</span>
            </div>
          `;
          gallery.appendChild(chip);
        }
      });

      card.appendChild(gallery);
    }
  }

  if (message.role === "assistant") {
    row.append(avatar, card);
  } else {
    row.append(card, avatar);
  }

  return row;
}

function renderAttachmentStrip() {
  if (!state.pendingAttachments.length) {
    elements.attachmentStrip.hidden = true;
    elements.attachmentStrip.innerHTML = "";
    return;
  }

  elements.attachmentStrip.hidden = false;
  elements.attachmentStrip.innerHTML = state.pendingAttachments
    .map((attachment) => `
      <div class="attachment-chip">
        <img src="${attachment.dataUrl}" alt="${escapeHtml(attachment.name)}">
        <div class="attachment-copy">
          <strong>${escapeHtml(trimText(attachment.name, 20))}</strong>
          <span class="attachment-name">Ready to send</span>
        </div>
        <button class="icon-button" type="button" data-remove-attachment="${attachment.id}" aria-label="Remove attachment">x</button>
      </div>
    `)
    .join("");
}

function createChatTitle(chat, prompt) {
  const cleaned = (prompt || "").trim();

  if (!cleaned) {
    return chat.title;
  }

  return trimText(cleaned, 34);
}

function countGeneratedImages() {
  return state.chats.reduce((sum, chat) => {
    const generatedCount = chat.messages.reduce((messageTotal, message) => {
      return (
        messageTotal +
        (message.attachments || []).filter((attachment) => attachment.type === "generated").length
      );
    }, 0);

    return sum + generatedCount;
  }, 0);
}

function autoGrowTextarea() {
  elements.promptInput.style.height = "auto";
  elements.promptInput.style.height = `${Math.min(elements.promptInput.scrollHeight, 180)}px`;
}

function fileToAttachment(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve({
        id: createId(),
        name: file.name,
        type: "upload",
        dataUrl: String(reader.result),
      });
    };

    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function formatRichText(text) {
  const safeText = escapeHtml(text || "");

  if (!safeText.trim()) {
    return "";
  }

  return safeText
    .split("\n\n")
    .map((block) => {
      const lines = block.split("\n").filter(Boolean);
      const isList = lines.every((line) => line.startsWith("- "));

      if (isList) {
        return `<ul>${lines
          .map((line) => `<li>${line.replace(/^- /, "")}</li>`)
          .join("")}</ul>`;
      }

      return `<p>${lines.join("<br>")}</p>`;
    })
    .join("");
}

function formatTimestamp(value) {
  if (!value) {
    return "Now";
  }

  const date = new Date(value);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();

  if (sameDay) {
    return date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function hashValue(value) {
  return Array.from(value).reduce((hash, character) => {
    return ((hash << 5) - hash + character.charCodeAt(0)) >>> 0;
  }, 0);
}

function trimText(text, length) {
  return text.length > length ? `${text.slice(0, length - 1)}...` : text;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function createId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

init();
