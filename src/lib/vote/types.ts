/** Shape returned by the /vote server actions to client forms. */
export type ActionState = { ok: true } | { ok: false; message: string } | null;

export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;
