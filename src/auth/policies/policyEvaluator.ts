import type {Policy, PolicyRule} from './policy.ts'
import type {PolicyContext} from "./policyContext.ts";

type RuleEvaluator<T extends PolicyRule> = (
    rule: T,
    ctx: PolicyContext
) => boolean

const evaluators: {
    [K in PolicyRule['type']]: RuleEvaluator<Extract<PolicyRule, { type: K }>>
} = {
    auth: (_rule, ctx) => ctx.isAuthenticated,

    'role:any': (rule, ctx) =>
        rule.roles.some((r) => ctx.roles.includes(r)),

    'role:all': (rule, ctx) =>
        rule.roles.every((r) => ctx.roles.includes(r)),

    'permission:any': (rule, ctx) =>
        rule.permissions.some((p) =>
            ctx.permissions.includes(p)
        ),

    'permission:all': (rule, ctx) =>
        rule.permissions.every((p) =>
            ctx.permissions.includes(p)
        ),

    predicate: (rule, ctx) => rule.evaluate(ctx),
}

export function evaluatePolicy(policy: Policy, ctx: PolicyContext): boolean {
    return policy.rules.every((rule) => {
        const evaluator = evaluators[rule.type] as (rule: PolicyRule, ctx: PolicyContext) => boolean;
        return evaluator(rule, ctx);
    })
}
