// irc-framework 的浏览器版还会读 process，浏览器里没有，先放一个空的。要在它之前引入
globalThis.process ??= { env: {}, nextTick: (f, ...a) => queueMicrotask(() => f(...a)) };
