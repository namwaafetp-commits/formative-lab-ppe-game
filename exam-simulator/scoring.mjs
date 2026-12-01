export function criterionPoints(criterion, profile) {
  return typeof criterion.points === "number" ? criterion.points : criterion.points[profile];
}

export function stationSteps(station, profile) {
  return station.steps.map(step => ({
    ...step,
    criteria: step.criteria.filter(criterion => criterionPoints(criterion, profile) !== null)
  })).filter(step => step.criteria.length > 0);
}

export function scorePpe(steps, entries, profile, rating) {
  return steps.map((expected, index) => {
    const entry = entries[index];
    const selected = steps.find(step => step.id === entry?.stepId);
    const decoys = entry?.decoys ?? [];
    if (!selected) return { expected, decoys, earned: 0, sequence: false, criteria: [] };

    const sequence = selected.id === expected.id;
    const criteria = selected.criteria.map(criterion => {
      const technique = entry.answers[criterion.id] === 0;
      const errors = Number(!sequence) + Number(!technique) + Number(decoys.length > 0);
      const level = errors === 0 ? "correct" : errors === 1 ? "mistake" : "omitted";
      const earned = criterionPoints(criterion, profile) * rating[level];
      return { criterion, technique, earned };
    });
    return { expected, selected, decoys, sequence, criteria, earned: criteria.reduce((total, row) => total + row.earned, 0) };
  });
}

export function scoreLab(tasks, entries) {
  return tasks.map((task, index) => {
    const entry = entries[index];
    if (task.kit) {
      const picked = entry?.kit ?? [];
      const missing = task.kit.filter(id => !picked.includes(id));
      const extra = picked.filter(id => !task.kit.includes(id));
      const earned = Number(!missing.length) + Number(picked.length > 0 && !extra.length);
      return { task, entry, missing, extra, max: 2, earned };
    }
    const answer = task.specimen ?? task.answer;
    if (answer) {
      return { task, entry, max: 1, earned: Number(entry?.selected === answer) };
    }
    const object = entry?.object === task.object;
    const technique = entry?.choice === 0;
    return { task, entry, object, technique, max: 2, earned: Number(object) + Number(technique) };
  });
}

export function sum(rows) {
  return rows.reduce((total, row) => total + row.earned, 0);
}
