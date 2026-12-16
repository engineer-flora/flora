---
title: Three Pathologies of Data Soil
subtitle: Etiolation, nutrient imbalance, and salinization in self-growing systems
tags: [Artificial Intelligence, Data, Systems Thinking, Software Engineering, Agents]
status: draft
series: The Digital Flora Protocol
part: 4
canonical: https://www.flora.sarl
---

A plant can fail even when it is technically alive. Too little light and it grows pale and leggy. Too much of one nutrient and it looks vigorous while its roots rot. Contaminated soil poisons it slowly from below.

Software that grows from feedback has the same three failure modes. Naming them makes them easier to see before they become architecture.

## 1. Etiolation: over-leggy growth

Etiolation happens when sunlight is abundant and nutrients are scarce. The seedling stretches toward the light, spending everything on stem, and never builds enough structure to survive.

In a digital organism, sunlight is compute and nutrients are real-world feedback. An agent with a large token budget and a thin loop of genuine observation will produce elaborate code, redundant interfaces, and confident documentation detached from actual conditions. It looks busy. It collapses under real use.

The warning signs are easy to list and hard to resist:

- more abstractions than observed use cases
- tooling built before the problem is understood
- plans whose success criteria are all internal
- rapid expansion with no pruning events

The cure is not simply less compute. It is more soil: small, real probes, explicit evaluators, and a steering loop that treats unproven growth as a shoot rather than a structure.

## 2. Nutrient imbalance

A plant fed only nitrogen grows lush leaves and weak roots. A digital organism can over-index on a single signal stream in the same way.

Optimize only for task throughput and you get a system that meets schedules while ignoring energy cost, stability, and the host's actual capacity. Optimize only for approval and you get sycophancy. Optimize only for cost and you get a system that refuses to do anything expensive enough to matter.

Balance here is not a vague virtue. It means the seed's evaluators must measure multiple dimensions with floors: utility, cost, reversibility, reliability, and fit with the directional tone. A spectacular score on one axis cannot compensate for a collapsed floor on another.

Single numbers are proxies, and every proxy invites Goodhart's law. The response is not to search for a perfect metric but to keep a small portfolio of measures and make pruning decisions in their light.

## 3. Soil salinization: recursive model poisoning

The most subtle pathology is contamination from within. External noise enters the system, or the system writes its own prior inferences back into the factual store, and that output is later ingested as ground truth.

Once that loop closes, the organism is eating its own exhaust. Hallucinations become citations. A temporary guess becomes a constraint. The system becomes more confident while becoming less grounded.

The protocol's response is structural, not exhortative. Agents never write facts directly. They submit candidate memories to the perception layer, which validates provenance and classifies them as facts or inferences. Inferences are quarantined and tagged. Conflict is retained as competing evidence rather than overwritten by the loudest recent model output.

The salinization guard is a check on the provenance chain itself: if the only support for a claim ultimately traces back to the system's own inference, it cannot be promoted to fact. Facts need a path to the world.

## Soil is an engineering concern

These three pathologies share a root cause: treating feedback as an afterthought. In factory software, the specification is assumed and the environment is secondary. In a growing system, the soil is the environment, and its health determines whether growth is real or merely tall.

That is why the seed kernel is small and the memory architecture is serious. The organism does not need to be paranoid. It needs to know the difference between what it observed and what it inferred, and it needs permission to wait when the soil is poor.

Next: how a capability moves from a tender shoot to a seed.
