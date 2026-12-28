export type Persona='companion'|'coach';
export type Role='user'|'assistant';
export type Session={token:string;expiresAt:string};
export type Message={id:string;role:Role;text:string;createdAt:string};
export type Turn={user:Message;assistant:Message};
export type Note={id:string;text:string;createdAt:string};
export type Items<T>={items:T[]};
