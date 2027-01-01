export const VOICE_LINES = {
  "doraemon": [
    "Which pocket was it?",
    "Found just the thing!",
    "Wrong door!",
    "My bell's still ringing!",
    "Switching gadgets!",
    "Empty the whole pocket!",
    "Time for a snack!"
  ],
  "goku": [
    "Show me your best!",
    "Now we're talking!",
    "Too slow!",
    "One more breath!",
    "Feel that energy!",
    "All my power!",
    "Let's go again!"
  ],
  "thanos": [
    "You challenge me?",
    "A costly decision.",
    "Predictable.",
    "I will endure.",
    "The stones awaken.",
    "Kneel before eternity!",
    "Silence at last."
  ],
  "spider-man": [
    "Got a minute?",
    "Make it quick!",
    "Missed by a web!",
    "That one stung!",
    "Suit, help me out!",
    "Web the whole place!",
    "Still made curfew!"
  ],
  "saitama": [
    "Is this the queue?",
    "Let's get it over with.",
    "Try the other hand.",
    "Oh, that hurt.",
    "Fine. Both hands.",
    "One good hit!",
    "Did I miss the sale?"
  ],
  "superman": [
    "Keep this fight here.",
    "Nobody gets hurt.",
    "I saw that coming.",
    "Still on my feet.",
    "Sunlight, at last.",
    "Clear the skies!",
    "Everyone's safe."
  ],
  "naruto": [
    "Race you to the top!",
    "You're already behind!",
    "Just a decoy!",
    "I never quit!",
    "We're in this together!",
    "Bring the whole squad!",
    "Ramen's on me!"
  ],
  "iron-man": [
    "Running a quick scan.",
    "Found your weak spot.",
    "Nice try, genius.",
    "Reserve power, now.",
    "Armor online.",
    "Fire every last cell!",
    "Run the replay."
  ],
  "gojo": [
    "Want a head start?",
    "You'll need it.",
    "Almost touched me.",
    "That woke me up.",
    "Blindfold off.",
    "Fold the horizon!",
    "Class dismissed."
  ],
  "thor": [
    "Hear that rumble?",
    "A storm approaches!",
    "Mind the hammer!",
    "I welcome the pain!",
    "Let the skies open!",
    "Thunder, strike now!",
    "A feast awaits!"
  ],
  "batman": [
    "Stay out of my way.",
    "You've been warned.",
    "I know that move.",
    "Focus. Breathe.",
    "Lights out.",
    "Into the shadows!",
    "The city's quiet."
  ],
  "ben-10": [
    "Pick a number!",
    "I have ten options.",
    "Wrong alien!",
    "Come on, recharge!",
    "Changing forms!",
    "Go for the giant!",
    "Best summer ever!"
  ],
  "deadpool": [
    "Who's writing this?",
    "I want a rewrite.",
    "Nice air punch.",
    "That'll grow back.",
    "Cue the music!",
    "Roll the credits!",
    "Where's my paycheck?"
  ],
  "luffy": [
    "Last one buys lunch!",
    "Make it a banquet!",
    "Stretch a little!",
    "I'm still hungry!",
    "Hear that heartbeat?",
    "Launch the whole ship!",
    "Save me some meat!"
  ],
  "kratos": [
    "Choose your ground.",
    "Hold nothing back.",
    "Guard your flank!",
    "Pain will pass.",
    "Rage, return to me!",
    "Break the earth!",
    "It is done."
  ],
  "shinchan": [
    "Is this recess?",
    "I brought snacks!",
    "Oops, wrong way!",
    "Don't tell Mom!",
    "Watch my dance!",
    "Super silly attack!",
    "I get dessert!"
  ],
  "homelander": [
    "Cameras rolling?",
    "Give them a show.",
    "Smile for the crowd.",
    "Who did that?",
    "Watch my eyes.",
    "Burn it all down!",
    "Keep clapping."
  ],
  "sasuke": [
    "Draw your weapon.",
    "No more waiting.",
    "I read your steps.",
    "I can still see.",
    "Eyes wide open.",
    "Split the sky!",
    "Our paths end here."
  ]
};

// Lines without a recording still have timed captions on every client.
export const hasRecording = id => id !== 'sasuke' && Object.hasOwn(VOICE_LINES,id);
