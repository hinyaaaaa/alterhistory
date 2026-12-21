# コマンド一覧（自動生成: npm run docs）

画面は `dispatch(world, { type, authority, ...引数 })` だけで世界を変える。引数の形は `js/core/wcde/commands.js` と `war-commands.js` の `defineCommand` を見る。

| type | 権限 | 領域 | 時期 |
|---|---|---|---|
| `action.cancel` | player_order, creator_intervention |  | running |
| `action.force` | player_order, creator_intervention |  | running |
| `action.start` | player_order, creator_intervention |  | running |
| `alliance.breach` | player_order | war_diplomacy | running |
| `alliance.create` | player_order | war_diplomacy | running |
| `alliance.expel` | player_order | war_diplomacy | running |
| `alliance.invite` | player_order | war_diplomacy | running |
| `alliance.leave` | player_order | war_diplomacy | running |
| `alliance.rename` | player_order | war_diplomacy | running |
| `alliance.respondCall` | player_order | war_diplomacy | running |
| `alliance.setObligation` | player_order | war_diplomacy | running |
| `alliance.suggestName` | player_order | war_diplomacy | running |
| `alliance.transferLead` | player_order | war_diplomacy | running |
| `battle.auto` | player_order |  | running |
| `battle.order` | player_order |  | running |
| `battle.reinforce` | player_order |  | running |
| `battle.tick` | player_order |  | running |
| `calendar.edit` | administrative, creator_intervention | clock | prehistory, founding, running |
| `call.bid` | player_order |  | running |
| `call.ledger` | player_order, administrative, creator_intervention |  | running |
| `capital.move` | player_order, creator_intervention | states | running |
| `clock.run` | administrative | clock | running |
| `clock.setSpeed` | administrative | clock | prehistory, founding, running |
| `conference.bid` | player_order | war_diplomacy | running |
| `conference.convene` | player_order | war_diplomacy | running |
| `conference.finish` | player_order | war_diplomacy | running |
| `conference.retract` | player_order | war_diplomacy | running |
| `control.release` | administrative | states | running |
| `control.take` | administrative | states | running |
| `corps.appoint` | player_order | war_diplomacy | running |
| `corps.appointChief` | player_order | war_diplomacy | running |
| `corps.commit` | player_order | war_diplomacy | running |
| `corps.convert` | player_order | war_diplomacy | running |
| `corps.create` | player_order | war_diplomacy | running |
| `corps.dismiss` | player_order | war_diplomacy | running |
| `corps.dismissChief` | player_order | war_diplomacy | running |
| `corps.merge` | player_order | war_diplomacy | running |
| `corps.order` | player_order | war_diplomacy | running |
| `corps.refresh` | player_order | war_diplomacy | running |
| `corps.rename` | player_order | war_diplomacy | running |
| `corps.renameUnit` | player_order | war_diplomacy | running |
| `corps.setComposition` | player_order | war_diplomacy | running |
| `corps.split` | player_order | war_diplomacy | running |
| `corps.transfer` | player_order | war_diplomacy | running |
| `creator.cancelIntervention` | creator_intervention | interventions | running |
| `creator.catastrophe` | creator_intervention | interventions | running |
| `creator.declareWar` | creator_intervention | interventions | running |
| `creator.dismissLeader` | creator_intervention | interventions | running |
| `creator.editState` | creator_intervention | interventions | running |
| `creator.forceEvent` | creator_intervention | interventions | running |
| `creator.found` | creator_intervention | interventions | running |
| `creator.intervene` | creator_intervention | interventions | running |
| `creator.killFigure` | creator_intervention | interventions | running |
| `creator.makePeace` | creator_intervention | interventions | running |
| `creator.religion.set` | creator_intervention | interventions | running |
| `creator.rename` | creator_intervention | interventions | founding, running |
| `creator.setFlag` | creator_intervention | interventions | running |
| `creator.setLaw` | creator_intervention | interventions | running |
| `creator.setRelation` | creator_intervention | interventions | running |
| `creator.setScar` | creator_intervention | interventions | running |
| `creator.startSituation` | creator_intervention | interventions | running |
| `creator.techEdit` | creator_intervention | interventions | running |
| `creator.techEditReset` | creator_intervention | interventions | running |
| `creator.techGrant` | creator_intervention | interventions | running |
| `crisis.backdown` | player_order |  | running |
| `crisis.demand.set` | player_order |  | running |
| `crisis.escalate` | player_order |  | running |
| `crisis.list` | player_order, administrative, creator_intervention |  | running |
| `crisis.mediate` | player_order |  | running |
| `crisis.mobilize` | player_order |  | running |
| `crisis.open` | player_order |  | running |
| `crisis.respond` | player_order |  | running |
| `crisis.tension` | player_order, administrative, creator_intervention |  | running |
| `crisis.view` | player_order, administrative, creator_intervention |  | running |
| `decision.resolve` | player_order | war_diplomacy | running |
| `diplomacy.dependency` | player_order | war_diplomacy | running |
| `diplomacy.pactCreate` | player_order | war_diplomacy | running |
| `diplomacy.pactJoin` | player_order | war_diplomacy | running |
| `diplomacy.pactLeave` | player_order | war_diplomacy | running |
| `diplomacy.peace` | player_order | war_diplomacy | running |
| `diplomacy.propose` | player_order | war_diplomacy | running |
| `doctrine.setSub` | player_order, creator_intervention |  | running |
| `doctrine.switch` | player_order, creator_intervention |  | running |
| `doctrine.switchCost` | player_order, administrative |  | prehistory, founding, running |
| `doctrine.why` | player_order, administrative, creator_intervention |  | running |
| `doctrine.xp` | player_order, administrative, creator_intervention |  | running |
| `founding.delegate` | administrative | states | founding |
| `founding.found` | player_order | states | founding |
| `founding.options` | administrative | states | founding, running |
| `founding.refresh` | administrative | states | founding |
| `guarantee.give` | player_order |  | running |
| `guarantee.revoke` | player_order |  | running |
| `neutrality.declare` | player_order |  | running |
| `news.ack` | administrative | integrity | prehistory, founding, running |
| `ops.covert` | player_order | war_diplomacy | running |
| `ops.nuclear` | player_order | war_diplomacy | running |
| `ops.nukeTargets` | player_order | war_diplomacy | running |
| `ops.run` | player_order | war_diplomacy | running |
| `pace.set` | player_order, administrative |  | running |
| `pact.secret.sign` | player_order |  | running |
| `peace.accept` | player_order | war_diplomacy | running |
| `peace.predict` | player_order, administrative, creator_intervention | war_diplomacy | running |
| `peace.preview` | player_order, administrative, creator_intervention | war_diplomacy | running |
| `peace.propose` | player_order | war_diplomacy | running |
| `peace.reject` | player_order | war_diplomacy | running |
| `post.appoint` | player_order |  | running |
| `post.dismiss` | player_order |  | running |
| `secret.list` | player_order, administrative, creator_intervention |  | running |
| `settlement.rename` | player_order, creator_intervention |  | running |
| `state.act` | player_order | states | running |
| `state.adoptDoctrine` | player_order | states | running |
| `state.changeLeader` | player_order, creator_intervention | states | running |
| `state.rename` | player_order, creator_intervention | states | running |
| `state.reorganize` | player_order, creator_intervention | states | running |
| `state.setFinance` | player_order, creator_intervention | states | running |
| `state.setFlag` | player_order, creator_intervention | states | running |
| `state.setOffices` | player_order, creator_intervention | states | running |
| `state.setOrbat` | player_order, creator_intervention | states | running |
| `state.setOrg` | player_order, creator_intervention | states | running |
| `state.setRegime` | player_order, creator_intervention | states | running |
| `surrender.accept` | player_order | war_diplomacy | running |
| `surrender.counter` | player_order | war_diplomacy | running |
| `surrender.resist` | player_order | war_diplomacy | running |
| `tech.path` | player_order, administrative, creator_intervention | tech | running |
| `tech.preview` | creator_intervention | tech | prehistory, founding, running |
| `tech.view` | player_order, administrative, creator_intervention | tech | running |
| `time.advance` | administrative | clock | running |
| `uprising.plan` | player_order | states | running |
| `uprising.start` | player_order | states | running |
| `view.past` | administrative | integrity | prehistory, founding, running |
| `war.callToArms` | player_order | war_diplomacy | running |
| `war.contribution` | player_order, administrative, creator_intervention | war_diplomacy | running |
| `war.declare` | player_order | war_diplomacy | running |
| `war.direct` | player_order | war_diplomacy | running |
| `war.mobilize` | player_order | war_diplomacy | running |
| `war.predict` | player_order, administrative, creator_intervention | war_diplomacy | running |
| `war.separatePeace` | player_order | war_diplomacy | running |
| `war.setPlan` | player_order | war_diplomacy | running |
| `war.setStance` | player_order | war_diplomacy | running |
| `war.setTactics` | player_order | war_diplomacy | running |
| `war.truce` | player_order | war_diplomacy | running |
| `war.view` | player_order, administrative, creator_intervention | war_diplomacy | running |
