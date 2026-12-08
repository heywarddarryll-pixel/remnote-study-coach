# Study Coach for RemNote

A Socratic study coach in RemNote's right sidebar. Open a document, press **Start**, and Claude quizzes you on it one question at a time: recall → explain → apply → compare → troubleshoot. It grades every answer honestly, asks how confident you were, brings weak spots back in new forms, and at the end turns what you missed into real RemNote flashcards (basic, two-way concept, and cloze).

Question styles: Bash/Linux (predict output, write the command, fix the script), Python (trace, debug, write), Cybersecurity/WGU (scenarios, exam-style multiple choice), General, or auto-detect.

## Setup
1. Install the plugin (Settings → Plugins → Build → Upload plugin, or Develop from localhost with `npm run dev`).
2. Settings → Plugins → Study Coach → paste your Anthropic API key (console.anthropic.com).
3. Open a document, open the Study Coach sidebar tab (or run the command "Study Coach: open sidebar"), press Start.

Buttons during a session: Hint, Skip, Harder, Easier, Speed round, Exam mode, End + cards.

Your notes and answers are sent only to api.anthropic.com using your own key.
