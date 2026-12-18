// Words and rules shared by the server, the screens and the preview.
export const OPEN = ['new', 'talking', 'agreed'];
export const STATUS = { new: 'New enquiry', talking: 'Talking', agreed: 'Buyer agreed', booked: 'Booked', completed: 'Deal closed', closed: 'Stopped' };

// Ready-made messages to Kaalnadai Bazar, so nobody has to type much.
export const TAGS = {
  buyer: ['Is this animal still available?', 'Can you reduce the price?', 'I want to see the animal. When can I?', 'Can you show it on a video call?',
    'How much milk does it give?', 'Is it healthy and vaccinated?', 'What is the transport charge?', 'I am ready to buy.'],
  seller: ['My animal is still available.', 'This is my lowest price.', 'I can reduce the price a little.', 'The animal is healthy and vaccinated.',
    'A buyer can come and see it.', 'Has any buyer asked about my animal?', 'When will I get the money?', 'I do not want to sell now.'],
};

// A booking is final. These are the only reasons to cancel one.
export const CANCEL = ['the buyer did not pay or backed out', 'the animal is sick, has died or is not as described'];

// The price Kaalnadai Bazar last gave this person, if any.
export const adminPrice = (messages) => [...messages].reverse().find((m) => m.sender === 'admin' && m.price)?.price || null;

// Catches phone numbers and links in the parts of a listing that everyone can read.
export const hasContact = (t) => /(?:\d[^\p{L}\d]{0,3}){7,}|@|https?:|www\.|whats\s*app|wa\.me/iu.test(String(t).normalize('NFKC'));
