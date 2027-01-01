# Battle dialogue

These are original synthetic English performances created with Sound. They are independent of the game announcer and voice chat. Each recorded fighter has seven edits from its own take, trimmed and loudness normalized for 24 kHz mono MP3 playback. Delivery and pitch can vary between lines.

The filenames pair the roster ID with a zero-based index in src/data/voice-lines.js. The order is opening, reply, evasion or taunt, low health, transformation, ultimate and victory. Sasuke has only captions. To add his voice later, supply seven matching audio files, update hasRecording and the expected coverage in the voice and browser tests, then rebuild the standalone file.
