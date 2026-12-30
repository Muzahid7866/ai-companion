export type Persona='companion'|'coach';
export type Role='user'|'assistant';
export type Session={token:string;expiresAt:string};
export type Feedback='up'|'down'|null;
// Older pilot servers may omit fields added in contract 0.4.
export type Message={id:string;role:Role;text:string;createdAt:string;starred?:boolean;feedback?:Feedback};
export type FoundMessage=Message&{persona:Persona};
export type MessagePage={items:Message[];hasMore?:boolean};
/** suggestion is a note the app may offer to save. The server has not saved it. */
export type Turn={user:Message;assistant:Message;suggestion?:string};
export const categories=['general','personal','work','study','home','ideas'] as const;
export type Category=typeof categories[number];
export type Note={id:string;text:string;createdAt:string;category?:Category;pinned?:boolean};
export type NoteChange={text?:string;category?:Category;pinned?:boolean};
export type Items<T>={items:T[]};
/** day is the user's local date, YYYY-MM-DD. */
export type Mood={day:string;mood:number;note:string;updatedAt:string};
export type SavedMood={entry:Mood;support:string|null};
export type MoodSummary={day:string;streak:number;total:number;average7:number|null;average30:number|null;counts30:number[]};
export type GoalStatus='active'|'done'|'archived';
export type Step={id:string;text:string;done:boolean};
export type Goal={id:string;title:string;details:string;status:GoalStatus;targetDate:string|null;createdAt:string;completedAt:string|null;steps:Step[]};
export type GoalInput={title:string;details:string;targetDate:string|null;steps?:string[]};
export type GoalChange=Partial<Omit<GoalInput,'steps'>>&{status?:GoalStatus};
export const lengths=['short','medium','long'] as const;
export const replyLanguages=['auto','English','Hindi','Hinglish'] as const;
export const tones=['gentle','balanced','direct'] as const;
export type Settings={replyLength:typeof lengths[number];replyLanguage:typeof replyLanguages[number];replyTone:typeof tones[number]};
type Allowance={used:number;limit:number};
export type Usage={chatCalls:Allowance;voiceSeconds:Allowance;resetsAt:string};
export type SignIn={id:string;createdAt:string;expiresAt:string;current:boolean};
