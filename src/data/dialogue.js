// Dialogue table. Each line: { en, ru (Roman Urdu), ur (Urdu script) }.
// Categories are triggered by combat events in src/game/dialogue.js. Fighter-specific lines
// (SIGNATURE) win over generic ones. Edit freely; keep lines short so they read in a reel.
export const LANGS = { en: 'English', ru: 'Roman Urdu', ur: 'Urdu' };

const L = (en, ru, ur) => ({ en, ru, ur });

export const GENERIC = {
  intro: [
    L("Let's see who goes viral today.", 'Dekhte hain aaj viral kaun hota hai.', 'دیکھتے ہیں آج وائرل کون ہوتا ہے۔'),
    L('I came here for a quick win.', 'Main yahan jaldi jeetne aaya hoon.', 'میں یہاں جلدی جیتنے آیا ہوں۔'),
    L('Warm-up done. Fight time.', 'Warm-up ho gaya. Ab fight.', 'وارم اپ ہو گیا۔ اب فائٹ۔'),
  ],
  taunt: [
    L('Come on, why so scared?', 'Aao na, darr kyun rahe ho?', 'آؤ نا، ڈر کیوں رہے ہو؟'),
    L("I'm right here.", 'Main toh yahin hoon.', 'میں تو یہیں ہوں۔'),
    L("Forget it, you can't do this.", 'Rehne do, tumse nahi hoga.', 'رہنے دو، تم سے نہیں ہو گا۔'),
    L('Get up, the comments are waiting.', 'Utho, comments wait kar rahe hain.', 'اٹھو، کمنٹس انتظار کر رہے ہیں۔'),
  ],
  dodge: [
    L('Missed! Get your eyes checked.', 'Miss! Aankhein check karwao.', 'مس! آنکھیں چیک کرواؤ۔'),
    L('That slow? Running on dial-up?', 'Itna slow? Dial-up pe chal rahe ho?', 'اتنا سلو؟ ڈائل اپ پہ چل رہے ہو؟'),
    L('Are you punching the air?', 'Hawa mein maar rahe ho kya?', 'ہوا میں مار رہے ہو کیا؟'),
  ],
  counter: [
    L("Here's your return gift!", 'Ye lo, return gift!', 'یہ لو، ریٹرن گفٹ!'),
    L('Remember this lesson.', 'Ye sabaq yaad rakhna.', 'یہ سبق یاد رکھنا۔'),
    L('Read you like a book.', 'Tumhe kitaab ki tarah parh liya.', 'تمہیں کتاب کی طرح پڑھ لیا۔'),
  ],
  miss: [
    L('How did that miss?', 'Ye attack kaise miss ho gaya?', 'یہ اٹیک کیسے مس ہو گیا؟'),
    L('My controller is broken.', 'Mera controller kharab hai.', 'میرا کنٹرولر خراب ہے۔'),
    L('Wait, what just happened?', 'Arey! Ye kya hua?', 'ارے! یہ کیا ہوا؟'),
  ],
  missReply: [
    L('Is your internet slow?', 'Internet slow hai kya?', 'انٹرنیٹ سلو ہے کیا؟'),
    L('Lag, bro? Sure.', 'Lag hai bhai? Haan haan.', 'لیگ ہے بھائی؟ ہاں ہاں۔'),
  ],
  lowHp: [
    L('Just... a little damage.', 'Bas... thoda sa damage hai.', 'بس... تھوڑا سا ڈیمج ہے۔'),
    L("I haven't given up yet!", 'Abhi haar nahi maani!', 'ابھی ہار نہیں مانی!'),
    L('Wait, let me breathe!', 'Ruko, saans toh lene do!', 'رکو، سانس تو لینے دو!'),
  ],
  transform: [
    L('Now see my real form!', 'Ab asli roop dekho!', 'اب اصلی روپ دیکھو!'),
    L('Level up!', 'Level up ho gaya!', 'لیول اپ ہو گیا!'),
  ],
  ultimate: [
    L('Game over now!', 'Ab khel khatam!', 'اب کھیل ختم!'),
    L("You'll remember this one!", 'Ye wala yaad rahega!', 'یہ والا یاد رہے گا!'),
  ],
  roundWin: [
    L('One round to me.', 'Ek round mera.', 'ایک راؤنڈ میرا۔'),
    L("Next one's mine too.", 'Agla bhi mera hai.', 'اگلا بھی میرا ہے۔'),
  ],
  roundLose: [
    L('That was a lucky shot.', 'Woh lucky shot tha.', 'وہ لکی شاٹ تھا۔'),
    L("Fine. Now I'm serious.", 'Theek hai. Ab main serious hoon.', 'ٹھیک ہے۔ اب میں سیریس ہوں۔'),
  ],
  victory: [
    L('Who would win? Obviously me.', 'Who would win? Obviously main.', 'کون جیتے گا؟ ظاہر ہے میں۔'),
    L("Too easy. Who's next?", 'Bohat aasaan. Agla kaun?', 'بہت آسان۔ اگلا کون؟'),
    L('Comment who I fight next!', 'Comment karo, agla kaun?', 'کمنٹ کرو، اگلا کون؟'),
  ],
  unexpected: [
    L('What is happening?!', 'Ye kya ho raha hai?!', 'یہ کیا ہو رہا ہے؟!'),
    L('Who turned off physics?', 'Kisi ne physics band kar di!', 'کسی نے فزکس بند کر دی!'),
    L('Is the sky falling?', 'Aasman gir raha hai kya?', 'آسمان گر رہا ہے کیا؟'),
  ],
  hitBig: [
    L("Felt that one, didn't you?", 'Ye wala mehsoos hua na?', 'یہ والا محسوس ہوا نا؟'),
    L("Ouch. That's going in the reel.", 'Ouch. Ye reel mein jayega.', 'آؤچ۔ یہ ریل میں جائے گا۔'),
  ],
  comeback: [
    L('Never count me out.', 'Mujhe kabhi count out mat karna.', 'مجھے کبھی کاؤنٹ آؤٹ مت کرنا۔'),
  ],
};

// Pre-fight conversations: a is said by the first speaker, b is the reply.
export const CONVERSATIONS = [
  { a: L("You're still standing here?", 'Tum abhi bhi yahin ho?', 'تم ابھی بھی یہیں ہو؟'), b: L('That was just the warm-up.', 'Abhi toh warm-up ho raha tha.', 'ابھی تو وارم اپ ہو رہا تھا۔') },
  { a: L("Mom said be home early, so let's be quick.", 'Ammi ne kaha jaldi ghar aana, toh jaldi karte hain.', 'امی نے کہا جلدی گھر آنا، تو جلدی کرتے ہیں۔'), b: L("I'll tell your mom you lost.", 'Tumhari ammi ko bataunga tum haar gaye.', 'تمہاری امی کو بتاؤں گا تم ہار گئے۔') },
  { a: L('My chai is getting cold. Hurry up.', 'Meri chai thandi ho rahi hai. Jaldi karo.', 'میری چائے ٹھنڈی ہو رہی ہے۔ جلدی کرو۔'), b: L("You'll be the one going cold.", 'Thande toh tum hoge, bas dekhte jao.', 'ٹھنڈے تو تم ہو گے، بس دیکھتے جاؤ۔') },
  { a: L('Is this a fight or a wedding dance?', 'Ye fight hai ya shaadi ka dance?', 'یہ فائٹ ہے یا شادی کا ڈانس؟'), b: L("Both. And you're not invited.", 'Dono. Aur tum invited nahi ho.', 'دونوں۔ اور تم انوائیٹڈ نہیں ہو۔') },
  { a: L('My power level is higher than your WiFi.', 'Mera power level tumhare WiFi se zyada hai.', 'میرا پاور لیول تمہارے وائی فائی سے زیادہ ہے۔'), b: L('So... basically zero?', 'Matlab... zero?', 'مطلب... زیرو؟') },
  { a: L('Bro, did they put you on easy mode?', 'Bhai, tumhe easy mode pe toh nahi lagaya?', 'بھائی، تمہیں ایزی موڈ پہ تو نہیں لگایا؟'), b: L('Easy mode is for you.', 'Easy mode tumhare liye hai.', 'ایزی موڈ تمہارے لیے ہے۔') },
];

export const SIGNATURE = {
  kaida: {
    intro: [L('Try to keep up.', 'Mere peeche aa sako toh aao.', 'میرے پیچھے آ سکو تو آؤ۔')],
    ultimate: [L('Thunder Rain!', 'Bijli ki barish!', 'بجلی کی بارش!')],
    victory: [L('Charged and undefeated.', 'Charged aur undefeated.', 'چارجڈ اور ناقابلِ شکست۔')],
  },
  brick: {
    intro: [L("I don't move. You move.", 'Main nahi hilta. Tum hiloge.', 'میں نہیں ہلتا۔ تم ہلو گے۔')],
    ultimate: [L('Tectonic Slam!', 'Zameen phat jayegi!', 'زمین پھٹ جائے گی!')],
    victory: [L('Solid.', 'Pakka.', 'پکّا۔')],
  },
  pockets: {
    intro: [L('I calculated this. You lose in 47 seconds.', 'Maine hisaab lagaya hai. 47 second mein haaroge.', 'میں نے حساب لگایا ہے۔ سینتالیس سیکنڈ میں ہارو گے۔')],
    ultimate: [L("Don't press the big red button... oops.", 'Laal button mat dabana... oops.', 'لال بٹن مت دبانا... اوہ۔')],
    victory: [L('Science wins again.', 'Science phir jeet gayi.', 'سائنس پھر جیت گئی۔')],
  },
  ronin: {
    intro: [L("Show me everything. I'll learn it.", 'Sab dikhao. Main seekh loonga.', 'سب دکھاؤ۔ میں سیکھ لوں گا۔')],
    ultimate: [L('Zero Hour.', 'Waqt khatam.', 'وقت ختم۔')],
    victory: [L('Predictable.', 'Pehle se pata tha.', 'پہلے سے پتا تھا۔')],
  },
  nova: {
    intro: [L('Kneel, and I might go easy.', 'Jhuk jao, shayad reham kar doon.', 'جھک جاؤ، شاید رحم کر دوں۔')],
    ultimate: [L('Witness a SUPERNOVA!', 'Supernova dekho!', 'سپرنووا دیکھو!')],
    victory: [L('Eleven galaxies. Now twelve.', 'Gyarah galaxies. Ab barah.', 'گیارہ کہکشائیں۔ اب بارہ۔')],
  },
  frost: {
    intro: [L("Chill. This won't take long.", 'Chill karo. Zyada der nahi lagegi.', 'چل کرو۔ زیادہ دیر نہیں لگے گی۔')],
    ultimate: [L('Absolute Zero.', 'Sab jam jayega.', 'سب جم جائے گا۔')],
    victory: [L('Ice to meet you.', 'Ice to meet you.', 'آئس ٹو میٹ یو۔')],
  },
  chacha: {
    intro: [L('Beta, say salaam first, then we fight.', 'Beta, pehle salaam karo, phir larte hain.', 'بیٹا، پہلے سلام کرو، پھر لڑتے ہیں۔')],
    ultimate: [L('Grand Finale! Call the neighbours!', 'Grand Finale! Mohalle walon ko bulao!', 'گرینڈ فنالے! محلے والوں کو بلاؤ!')],
    victory: [L('Uncle never loses.', 'Chacha kabhi nahi haarta.', 'چاچا کبھی نہیں ہارتا۔')],
  },
  sentinel: {
    intro: [L('Threat detected. Mood: annoyed.', 'Khatra detect hua. Mood: kharab.', 'خطرہ ڈیٹیکٹ ہوا۔ موڈ: خراب۔')],
    ultimate: [L('Orbital Strike authorised.', 'Orbital Strike approved.', 'آربیٹل اسٹرائیک منظور۔')],
    victory: [L('Threat neutralised. Back to sleep mode.', 'Khatra khatam. Wapas sleep mode.', 'خطرہ ختم۔ واپس سلیپ موڈ۔')],
  },
  kiko: {
    intro: [L('Package for you. Signature required.', 'Aapka parcel aaya hai. Sign kar dein.', 'آپ کا پارسل آیا ہے۔ سائن کر دیں۔')],
    ultimate: [L('Cargo Avalanche! Everything must go!', 'Cargo Avalanche! Sab kuch bahar!', 'کارگو ایولانچ! سب کچھ باہر!')],
    victory: [L('Delivered. On time, as always.', 'Deliver ho gaya. Hamesha ki tarah time pe.', 'ڈیلیور ہو گیا۔ ہمیشہ کی طرح وقت پر۔')],
  },
  kenzo: {
    intro: [L('You look strong. This is going to be fun!', 'Tum strong lagte ho. Mazaa aayega!', 'تم طاقتور لگتے ہو۔ مزہ آئے گا!')],
    ultimate: [L('Everyone, lend me your energy!', 'Sab apni taaqat mujhe do!', 'سب اپنی طاقت مجھے دو!')],
    transform: [L('Still mind. Fast body.', 'Dimaagh shaant. Jism tez.', 'دماغ شانت۔ جسم تیز۔')],
    victory: [L('Good fight! Same time tomorrow?', 'Achi fight thi! Kal phir?', 'اچھی فائٹ تھی! کل پھر؟')],
  },
  zaruk: {
    intro: [L('I have taken a hundred worlds. This roof is next.', 'Main sau duniya jeet chuka hoon. Ab yeh chhat.', 'میں سو دنیائیں جیت چکا ہوں۔ اب یہ چھت۔')],
    ultimate: [L('Reality bends to me.', 'Haqeeqat meri marzi se chalti hai.', 'حقیقت میری مرضی سے چلتی ہے۔')],
    victory: [L('Another crystal for the collection.', 'Collection mein ek aur crystal.', 'کلیکشن میں ایک اور کرسٹل۔')],
  },
  tangle: {
    intro: [L('Okay, okay. Nobody panic. Especially me.', 'Theek hai, theek hai. Koi na ghabraye. Khaas kar main.', 'ٹھیک ہے، ٹھیک ہے۔ کوئی نہ گھبرائے۔ خاص کر میں۔')],
    ultimate: [L('Tangle Storm! Hope you are not ticklish!', 'Tangle Storm! Gudgudi toh nahi hoti?', 'ٹینگل اسٹارم! گدگدی تو نہیں ہوتی؟')],
    victory: [L('All wrapped up. Get it? Wrapped?', 'Lapet diya. Samjhe? Lapet diya!', 'لپیٹ دیا۔ سمجھے؟ لپیٹ دیا!')],
  },
  jim: {
    intro: [L('Can we make this quick? There is a sale at the market.', 'Jaldi khatam karein? Bazaar mein sale lagi hai.', 'جلدی ختم کریں؟ بازار میں سیل لگی ہے۔')],
    ultimate: [L('Okay. One real punch.', 'Theek hai. Ek asli mukka.', 'ٹھیک ہے۔ ایک اصلی مکا۔')],
    victory: [L('Huh. One punch again.', 'Hmm. Phir ek hi mukka.', 'ہمم۔ پھر ایک ہی مکا۔')],
  },
  sunward: {
    intro: [L('Let us keep this fair. Nobody needs to get hurt.', 'Fair fight karte hain. Kisi ko chot na lage.', 'فیئر فائٹ کرتے ہیں۔ کسی کو چوٹ نہ لگے۔')],
    ultimate: [L('Falling Star!', 'Toot-ta Tara!', 'ٹوٹتا تارا!')],
    victory: [L('Thank you for the fight. Get some sun.', 'Fight ka shukriya. Thodi dhoop le lo.', 'فائٹ کا شکریہ۔ تھوڑی دھوپ لے لو۔')],
  },
  ren: {
    intro: [L('Five of me, one of you. Fair, right?', 'Paanch main, ek tum. Fair hai na?', 'پانچ میں، ایک تم۔ فیئر ہے نا؟')],
    ultimate: [L('Gale Star!', 'Toofani Sitara!', 'طوفانی ستارہ!')],
    transform: [L('Storm Mode! Now it gets loud.', 'Storm Mode! Ab shor hoga.', 'اسٹارم موڈ! اب شور ہو گا۔')],
    victory: [L('Told you I would win. Told you five times.', 'Kaha tha jeetunga. Paanch baar kaha tha.', 'کہا تھا جیتوں گا۔ پانچ بار کہا تھا۔')],
  },
  rocco: {
    intro: [L('My lunch break is ten minutes. You get five.', 'Mera lunch break das minute ka hai. Tumhare paas paanch.', 'میرا لنچ بریک دس منٹ کا ہے۔ تمہارے پاس پانچ۔')],
    ultimate: [L('MELTDOWN!', 'Sab tabah!', 'سب تباہ!')],
    transform: [L('Now I am ANGRY.', 'Ab mujhe GUSSA aa gaya.', 'اب مجھے غصہ آ گیا۔')],
    victory: [L('...Okay. I feel better now.', '...Theek hai. Ab behtar lag raha hai.', '...ٹھیک ہے۔ اب بہتر لگ رہا ہے۔')],
  },
  ace: {
    intro: [L('Version 46. Let us see if this one explodes.', 'Version 46. Dekhte hain yeh wala phat-ta hai ya nahi.', 'ورژن چھیالیس۔ دیکھتے ہیں یہ والا پھٹتا ہے یا نہیں۔')],
    ultimate: [L('All power to the beam!', 'Saari power beam mein!', 'ساری پاور بیم میں!')],
    victory: [L('Genius, again. Write that down.', 'Phir se genius. Likh lo.', 'پھر سے جینئس۔ لکھ لو۔')],
  },
  sorin: {
    intro: [L('Go ahead. Hit me. If you can.', 'Chalo, maaro. Agar maar sako.', 'چلو، مارو۔ اگر مار سکو۔')],
    ultimate: [L('Erase.', 'Mita do.', 'مٹا دو۔')],
    victory: [L('You never even touched me.', 'Tum mujhe chhoo bhi nahi sake.', 'تم مجھے چھو بھی نہیں سکے۔')],
  },
  skarn: {
    intro: [L('The storm and I have come for you!', 'Toofan aur main, dono tumhare liye aaye hain!', 'طوفان اور میں، دونوں تمہارے لیے آئے ہیں!')],
    ultimate: [L('Storm Lance!', 'Toofani Bhala!', 'طوفانی بھالا!')],
    transform: [L('Wear the crown, ride the storm!', 'Taaj pehno, toofan pe chadho!', 'تاج پہنو، طوفان پہ چڑھو!')],
    victory: [L('Sing of this fight at the feast!', 'Daawat mein is fight ke geet gao!', 'دعوت میں اس فائٹ کے گیت گاؤ!')],
  },
  nightjar: {
    intro: [L('I studied you for three weeks. You have a weakness.', 'Maine teen hafte tumhe study kiya. Tumhari ek kamzori hai.', 'میں نے تین ہفتے تمہیں اسٹڈی کیا۔ تمہاری ایک کمزوری ہے۔')],
    ultimate: [L('Lesson starts now.', 'Sabaq ab shuru.', 'سبق اب شروع۔')],
    victory: [L('Case closed.', 'Case band.', 'کیس بند۔')],
  },
  zeke: {
    intro: [L('Okay, watch. Which button... this one!', 'Ruko, kaunsa button... yeh wala!', 'رکو، کون سا بٹن... یہ والا!')],
    ultimate: [L('Cosmic Form! Wait, what is this one?', 'Cosmic Form! Ruko, yeh kaunsa hai?', 'کاسمک فارم! رکو، یہ کون سا ہے؟')],
    transform: [L('Wild Form! I did not pick this!', 'Wild Form! Maine yeh nahi chuna tha!', 'وائلڈ فارم! میں نے یہ نہیں چنا تھا!')],
    victory: [L('Best wristband ever.', 'Sab se zabardast wristband.', 'سب سے زبردست رسٹ بینڈ۔')],
  },
  vorgath: {
    intro: [L('A thousand years asleep, and this is who wakes me?', 'Hazaar saal so kar utha, aur yeh mila?', 'ہزار سال سو کر اٹھا، اور یہ ملا؟')],
    ultimate: [L('A thousand strikes.', 'Hazaar waar.', 'ہزار وار۔')],
    transform: [L('Look at my true face.', 'Meri asli shakal dekho.', 'میری اصلی شکل دیکھو۔')],
    victory: [L('Kneel. Then leave my roof.', 'Ghutne tek do. Phir meri chhat se jao.', 'گھٹنے ٹیک دو۔ پھر میری چھت سے جاؤ۔')],
  },
  quip: {
    intro: [L('Hi, camera! Yes, you. Hit follow.', 'Hi camera! Haan, tum. Follow karo.', 'ہائے کیمرہ! ہاں، تم۔ فالو کرو۔')],
    ultimate: [L('Twin Blade Tantrum! No refunds!', 'Twin Blade Tantrum! Paise wapas nahi!', 'ٹوئن بلیڈ ٹینٹرم! پیسے واپس نہیں!')],
    victory: [L('And that is a wrap. Clip it.', 'Bas, shoot khatam. Clip bana lo.', 'بس، شوٹ ختم۔ کلپ بنا لو۔')],
  },
  bao: {
    intro: [L('Win first, then dumplings!', 'Pehle jeet, phir dumplings!', 'پہلے جیت، پھر ڈمپلنگز!')],
    ultimate: [L('Mega Fist Cannon!', 'Mega Mukka Cannon!', 'میگا مکا کینن!')],
    transform: [L('Party Mode! Everybody bounce!', 'Party Mode! Sab uchhlo!', 'پارٹی موڈ! سب اچھلو!')],
    victory: [L('I am starving. Who is cooking?', 'Bhook lagi hai. Khana kaun banayega?', 'بھوک لگی ہے۔ کھانا کون بنائے گا؟')],
  },
  tarkon: {
    intro: [L('A thousand arenas. You are one more.', 'Hazaar akhaaray. Tum ek aur.', 'ہزار اکھاڑے۔ تم ایک اور۔')],
    ultimate: [L("Exile's Fury!", 'Jalawatan ka Gussa!', 'جلاوطن کا غصہ!')],
    transform: [L('No more holding back.', 'Ab koi rok nahi.', 'اب کوئی روک نہیں۔')],
    victory: [L('Rest now. I will not.', 'Ab aaram karo. Main nahi karunga.', 'اب آرام کرو۔ میں نہیں کروں گا۔')],
  },
  vincent: {
    intro: [L('I will be quick. I am retired.', 'Jaldi karunga. Main retired hoon.', 'جلدی کروں گا۔ میں ریٹائرڈ ہوں۔')],
    ultimate: [L('Places, everyone.', 'Sab apni jagah.', 'سب اپنی جگہ۔')],
    victory: [L('That is a take.', 'Take ok hai.', 'ٹیک اوکے ہے۔')],
  },
  tito: {
    intro: [L('Hehe. Catch me if you can!', 'Hehe. Pakad sako toh pakdo!', 'ہی ہی۔ پکڑ سکو تو پکڑو!')],
    ultimate: [L('Wiggle Dance! Everybody dance!', 'Wiggle Dance! Sab naacho!', 'وِگل ڈانس! سب ناچو!')],
    victory: [L('I won! Now ice cream!', 'Main jeet gaya! Ab ice cream!', 'میں جیت گیا! اب آئس کریم!')],
  },
  paragon: {
    intro: [L('Smile for the camera. Not you. Me.', 'Camera ke liye muskurao. Tum nahi. Main.', 'کیمرے کے لیے مسکراؤ۔ تم نہیں۔ میں۔')],
    ultimate: [L('Look up. Way up.', 'Upar dekho. Bohat upar.', 'اوپر دیکھو۔ بہت اوپر۔')],
    victory: [L('Did everyone get that? Post it.', 'Sab ne record kiya? Post karo.', 'سب نے ریکارڈ کیا؟ پوسٹ کرو۔')],
  },
};

// Matchup chats: when these two meet one on one, they usually open with this instead of a random chat.
// The first id says line a.
export const RIVALRIES = [
  { ids: ['sunward', 'paragon'], a: L('A hero does not need cameras.', 'Hero ko camera ki zaroorat nahi hoti.', 'ہیرو کو کیمرے کی ضرورت نہیں ہوتی۔'), b: L('Then why are they all pointed at me?', 'Toh saare camere mujh pe kyun hain?', 'تو سارے کیمرے مجھ پہ کیوں ہیں؟') },
  { ids: ['kenzo', 'jim'], a: L('I heard you win with one punch. Show me!', 'Suna hai tum ek mukke se jeet-te ho. Dikhao!', 'سنا ہے تم ایک مکے سے جیتتے ہو۔ دکھاؤ!'), b: L('Sure. After the sale.', 'Zaroor. Sale ke baad.', 'ضرور۔ سیل کے بعد۔') },
  { ids: ['sorin', 'vorgath'], a: L('A thousand years old and still slow.', 'Hazaar saal ka ho kar bhi dheema.', 'ہزار سال کا ہو کر بھی دھیما۔'), b: L('Your wall will break. They all do.', 'Tumhari deewar tootegi. Sab ki toot-ti hai.', 'تمہاری دیوار ٹوٹے گی۔ سب کی ٹوٹتی ہے۔') },
  { ids: ['ace', 'nightjar'], a: L('My suit cost more than your city.', 'Mera suit tumhare sheher se mehnga hai.', 'میرا سوٹ تمہارے شہر سے مہنگا ہے۔'), b: L('And I know where it is weak.', 'Aur mujhe pata hai iski kamzori kahan hai.', 'اور مجھے پتا ہے اس کی کمزوری کہاں ہے۔') },
  { ids: ['tito', 'kiko'], a: L('Robot! Robot! Can I ride you?', 'Robot! Robot! Tum pe baith sakta hoon?', 'روبوٹ! روبوٹ! تم پہ بیٹھ سکتا ہوں؟'), b: L('Not on my delivery list.', 'Yeh meri delivery list mein nahi.', 'یہ میری ڈیلیوری لسٹ میں نہیں۔') },
  { ids: ['skarn', 'kaida'], a: L('Only one of us rules the lightning.', 'Bijli pe hum mein se ek hi raaj karega.', 'بجلی پہ ہم میں سے ایک ہی راج کرے گا۔'), b: L('Then keep up, old man.', 'Toh peeche peeche aao, buddhe.', 'تو پیچھے پیچھے آؤ، بڈھے۔') },
  { ids: ['rocco', 'brick'], a: L('Big guy. Let us see who breaks first.', 'Bara aadmi. Dekhte hain pehle kaun toot-ta hai.', 'بڑا آدمی۔ دیکھتے ہیں پہلے کون ٹوٹتا ہے۔'), b: L('Stones do not break.', 'Patthar nahi toot-te.', 'پتھر نہیں ٹوٹتے۔') },
  { ids: ['zaruk', 'tarkon'], a: L('Kneel, and I will let you guard my throne.', 'Jhuk jao, toh apne takht ka pehredaar bana dunga.', 'جھک جاؤ، تو اپنے تخت کا پہرے دار بنا دوں گا۔'), b: L('I knelt once. Never again.', 'Ek baar jhuka tha. Dobara nahi.', 'ایک بار جھکا تھا۔ دوبارہ نہیں۔') },
  { ids: ['quip', 'vincent'], a: L('Hey, stunt guy! Can I get an autograph?', 'Oye stunt wale! Autograph milega?', 'اوئے اسٹنٹ والے! آٹوگراف ملے گا؟'), b: L('After the take.', 'Take ke baad.', 'ٹیک کے بعد۔') },
  { ids: ['ren', 'tangle'], a: L('You talk a lot for one person.', 'Ek bande ke hisaab se bohat bolte ho.', 'ایک بندے کے حساب سے بہت بولتے ہو۔'), b: L('You ARE five people!', 'Tum toh khud paanch ho!', 'تم تو خود پانچ ہو!') },
  { ids: ['bao', 'chacha'], a: L('Chacha! Is there food after this?', 'Chacha! Iske baad khana hai?', 'چاچا! اس کے بعد کھانا ہے؟'), b: L('Win first, then biryani.', 'Pehle jeeto, phir biryani.', 'پہلے جیتو، پھر بریانی۔') },
  { ids: ['zeke', 'frost'], a: L('Ooh, ice powers! I have those too. Somewhere.', 'Ooh, barf wali power! Mere paas bhi hai. Kahin.', 'اوہ، برف والی پاور! میرے پاس بھی ہے۔ کہیں۔'), b: L('Find it quickly.', 'Jaldi dhoondo.', 'جلدی ڈھونڈو۔') },
];

// Priority decides what interrupts what; cooldown is per speaker per category (seconds).
export const CATEGORY_RULES = {
  intro: { priority: 5, cooldown: 0, chance: 1 },
  convo: { priority: 6, cooldown: 0, chance: 1 },
  ultimate: { priority: 5, cooldown: 0, chance: 1 },
  transform: { priority: 5, cooldown: 0, chance: 1 },
  victory: { priority: 6, cooldown: 0, chance: 1 },
  roundWin: { priority: 4, cooldown: 0, chance: 0.9 },
  roundLose: { priority: 3, cooldown: 0, chance: 0.6 },
  comeback: { priority: 5, cooldown: 0, chance: 1 },
  counter: { priority: 3, cooldown: 9, chance: 0.6 },
  dodge: { priority: 2, cooldown: 10, chance: 0.35 },
  miss: { priority: 2, cooldown: 12, chance: 0.45 },
  missReply: { priority: 2, cooldown: 12, chance: 0.8 },
  lowHp: { priority: 4, cooldown: 30, chance: 1 },
  taunt: { priority: 3, cooldown: 8, chance: 1 },
  unexpected: { priority: 4, cooldown: 8, chance: 0.9 },
  hitBig: { priority: 2, cooldown: 12, chance: 0.4 },
};
