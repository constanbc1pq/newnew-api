/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
export const RIVER_SAFETY_TIP_KEYS = [
  'Start with a dedicated RIVER API key. Clear boundaries make everyday access easier to manage.',
  'Keep API keys on your server. A browser bundle is a public place.',
  'Share the task, not the whole file. Give the model only the context it needs.',
  'Replace names, phone numbers and account details with placeholders before sending a request.',
  'Use a different key for each application. When usage changes, you know where to look.',
  'Match permissions to the task. Everyday work rarely needs every capability.',
  'Set a budget before connecting an application. Clear limits make experimentation easier.',
  'An unexpected usage spike is a good reason to review keys and recent activity.',
  'Rotate exposed keys promptly. A suspected leak is worth acting on.',
  'Check the destination domain before entering a key. Familiar branding is only part of the check.',
  'Choose clients with a visible API endpoint. A clear route is easier to understand.',
  'Use HTTPS for remote connections. Give the journey the same care as the destination.',
  "Review the model provider's data policy before sending sensitive material.",
  'Redact credentials from logs and screenshots. Show the issue, not the secret.',
  'Keep production and test keys separate. A small experiment deserves its own boundary.',
  'Keep RIVER credentials out of chats and shared documents. Use a secrets manager for handoffs.',
  'Remove keys from applications you no longer use. Fewer open doors mean less to keep track of.',
  'Review access before inviting collaborators. Working together does not require sharing every key.',
  'Use synthetic data for your first request. Confirm the connection before adding real context.',
  'Make usage reviews a habit. A few quiet checks keep your RIVER workflow in view.',
] as const
