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

import { FIGHTERS } from './fighters.js';
export const SIGNATURE = Object.fromEntries(FIGHTERS.map(f=>{
  const call=f.ultimate.name+'!';
  return [f.id,{ultimate:[L(call,call,call)]}];
}));
SIGNATURE.doraemon.intro=[L('One pocket. Plenty of surprises.', 'Aik pocket, itne surprises!', 'ایک جیب، اتنے سرپرائز!')];
SIGNATURE.naruto.intro=[L('How many of me can you handle?', 'Kitne Naruto sambhal lo ge?', 'کتنے ناروٹو سنبھال لو گے؟')];
SIGNATURE.shinchan.intro=[L('Can we get snacks after this?', 'Is ke baad snacks milen ge?', 'اس کے بعد کچھ کھانے کو ملے گا؟')];
export const RIVALRIES = [
  { ids: ['superman', 'homelander'], a: L('A hero does not need cameras.', 'Hero ko camera ki zaroorat nahi hoti.', 'ہیرو کو کیمرے کی ضرورت نہیں ہوتی۔'), b: L('Then why are they all pointed at me?', 'Toh saare camere mujh pe kyun hain?', 'تو سارے کیمرے مجھ پہ کیوں ہیں؟') },
  { ids: ['goku', 'saitama'], a: L('I heard you win with one punch. Show me!', 'Suna hai tum ek mukke se jeet-te ho. Dikhao!', 'سنا ہے تم ایک مکے سے جیتتے ہو۔ دکھاؤ!'), b: L('Sure. After the sale.', 'Zaroor. Sale ke baad.', 'ضرور۔ سیل کے بعد۔') },
  { ids: ['iron-man', 'batman'], a: L('My suit cost more than your city.', 'Mera suit tumhare sheher se mehnga hai.', 'میرا سوٹ تمہارے شہر سے مہنگا ہے۔'), b: L('And I know where it is weak.', 'Aur mujhe pata hai iski kamzori kahan hai.', 'اور مجھے پتا ہے اس کی کمزوری کہاں ہے۔') },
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
