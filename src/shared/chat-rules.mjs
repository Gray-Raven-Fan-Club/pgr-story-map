// 聊天的规则，网页（chat-box.mjs）和管理员程序（server/chat/keeper.mjs）共用
import { advert } from '../map/marks-text.mjs';
export const ROOM = '#map', KEEPER = '管理员', LONG = 100, NAME = 12, TWICE = '同一句话说太多遍了', ONLY = '这里只能发文字', REST = '先歇一小时';
// 发出去之前收拾一下：换行、看不见的字、叠了很多层的符号都去掉
export const neat = (s, n = LONG) => [...String(s).normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').replace(/\p{M}{3,}/gu, '').trim()].slice(0, n).join('').trim();
// 名字里不能有空格和聊天室自己要用的符号，也不能用数字开头
export const nameOf = s => neat(s, 40).replace(/[\s!@#$%&*?.,:;~+'"`/\\<>|=(){}[\]^]/g, '').replace(/^[-\d]+/, '').slice(0, NAME);
export const wrong = s => advert(s) ? '不能发链接和联系方式' : [...s].length > LONG ? '太长了' : /(.)\1{14,}/u.test(s) ? '别刷屏' : '';
