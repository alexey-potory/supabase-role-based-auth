import {auth, policy, roleAny} from "./policyBuilders.ts";
import {Roles} from "../types.ts";

export const Policies = {
    adminOrModerator: policy(
        auth(),
        roleAny(Roles.ADMIN, Roles.MODERATOR)
    ),
}