export function DesignSystemChoiceControls() {
  return (
    <fieldset>
      <legend>Choice controls</legend>
      <label>
        <input type="checkbox" defaultChecked /> Force unavailable options
      </label>
      <label>
        <input name="route-style" type="radio" defaultChecked /> Show all routes
      </label>
      <label>
        <input name="route-style" type="radio" /> Focus current route
      </label>
    </fieldset>
  );
}
