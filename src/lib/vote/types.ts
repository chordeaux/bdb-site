/** Shape returned by the /vote server actions to client forms. */
export type ActionState = { ok: true } | { ok: false; message: string } | null;

export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** Two-step email-code login: ask for the email, then for the code sent to it. */
export type EmailCodeState =
  | { step: "email"; error?: string }
  | { step: "code"; email: string; notice?: string; error?: string }
  | { step: "done" }
  | null;

export type EmailCodeAction = (prev: EmailCodeState, formData: FormData) => Promise<EmailCodeState>;
