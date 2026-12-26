import "./CocFlowcharts.css";

type Branch = [title:string, detail:string, tone?:string];
type Stage = [question:string, ...options:Branch[]];

function combat(uk:boolean):Stage[] {
	return uk ? [
		["Визнач черговість за DEX", ["Від вищого значення до нижчого", "Готова вогнепальна зброя → постріл на DEX + 50. Якщо зброю ще треба дістати, стріляй на звичайній DEX."]],
		["Засідка • ціль помітила напад?", ["Так · звичайна черга", "За обставинами перевір Spot Hidden, Listen або Psychology.", "safe"], ["Ні · раптовий напад", "Хранитель дає автоматичне влучання або бонусний кубик. Після нападу повернись до черги DEX.", "warn"]],
		["Хід учасника", ["Атака зблизька", "Перейди до реакції захисника ↓"], ["Маневр", "Порівняй Build. За кожен пункт відставання ініціатора дай штрафний кубик. Різниця 3+ → маневр неможливий.", "warn"], ["Втеча", "Якщо шлях вільний, вийди з бою. Якщо переслідують, розіграй погоню."]],
		["Реакція в ближньому бою • порівняй рівні успіху", ["Dodge · ухилення", "Для влучання нападник має перевершити захисника. За однакового успіху захисник ухиляється.", "safe"], ["Fight Back · удар у відповідь", "Вищий успіх завдає шкоди. За однакового успіху влучає нападник.", "warn"], ["Maneuver · маневр", "Порівняй результати як для Fight Back. Перемога маневром дає заявлений ефект замість шкоди."]],
		["Хто завдає шкоди?", ["Обидва провалили", "Шкоди немає. Бойові кидки не можна повторити через Push."], ["Звичайне влучання", "Кинь шкоду зброї та додай належний бонус шкоди (DB). Для успішного Fight Back це діє навіть за Extreme."], ["Extreme нападника", "Тупа зброя → максимум шкоди та DB. Для пронизувальної зброї додатково кинь шкоду зброї.", "danger"]],
		["Перед наступною атакою", ["Outnumbered · чисельна перевага", "Після Dodge або Fight Back наступні атаки зблизька по цій цілі до кінця раунду отримують бонусний кубик. Для істоти з кількома атаками спочатку врахуй стільки реакцій, скільки в неї атак."], ["Є шкода → Шкода й лікування", "Визнач наслідки, потім переходь до наступного учасника за DEX. Наприкінці раунду перевір тих, хто помирає."]],
	] : [
		["Set the order by DEX", ["Highest to lowest", "Ready firearm → fire at DEX + 50. If the weapon must be drawn, fire at normal DEX."]],
		["Ambush • did the target anticipate the attack?", ["Yes · normal order", "Use Spot Hidden, Listen or Psychology as appropriate.", "safe"], ["No · surprise attack", "The Keeper grants an automatic hit or a bonus die. Resume DEX order after the attack.", "warn"]],
		["Take a turn", ["Melee attack", "Continue to the defender’s reaction ↓"], ["Maneuver", "Compare Build. Apply one penalty die per point the initiator is smaller. A deficit of 3+ makes the maneuver impossible.", "warn"], ["Flee", "Leave combat if the way is clear. Resolve a chase if pursued."]],
		["Melee response • compare success levels", ["Dodge", "The attacker must beat the defender. Equal successes favor the defender.", "safe"], ["Fight Back", "Higher success deals damage. Equal successes favor the attacker.", "warn"], ["Maneuver", "Resolve as Fight Back. A winning maneuver applies the intended effect instead of damage."]],
		["Who deals damage?", ["Both failed", "Neither deals damage. Combat rolls cannot be pushed."], ["Normal hit", "Roll weapon damage plus applicable damage bonus (DB). This also applies to an Extreme Fight Back."], ["Extreme attack", "Blunt → maximum damage and applicable DB. Impaling → add another roll of weapon damage.", "danger"]],
		["Before the next attack", ["Outnumbered", "After a Dodge or Fight Back, further melee attacks against the target this round gain a bonus die. A creature with multiple attacks can respond once per attack before this applies."], ["Hit → Damage & Healing", "Resolve injury, then continue in DEX order. Check dying characters at the end of the round."]],
	];
}

function damage(uk:boolean):Stage[] {
	return uk ? [
		["Порівняй шкоду від одного удару після броні з максимумом HP", ["Менше ½ максимуму", "Відніми шкоду. Наявна тяжка рана залишається. → 02"], ["Від ½ до менш ніж максимум", "Major Wound · познач тяжку рану. Ціль падає. Якщо HP залишились, перевір CON. Провал → непритомність. → 02", "warn"], ["Дорівнює максимуму або більше", "Миттєва смерть. Стабілізація неможлива.", "danger"]],
		["Скільки HP залишилося?", ["Більше нуля", "Лікування → 05. Перевір, чи є тяжка рана.", "safe"], ["0 HP · без тяжкої рани", "Непритомність. Перейди до лікування → 05."], ["0 HP · є тяжка рана", "Непритомність і стан Dying. Потрібна перша допомога ↓", "danger"]],
		["Dying • чи вдалася First Aid?", ["Так · тимчасова стабілізація", "Додай 1 тимчасове HP. Перевірки щораунду припиняються. Потрібна Medicine → 04.", "safe"], ["Ні · перевір CON", "Наприкінці наступного раунду після втрати свідомості й кожного наступного раунду. Успіх → повтори 03. Провал → смерть.", "danger"]],
		["Стабілізація • чи вдалася Medicine?", ["Так · стан стабільний", "Щогодинні перевірки припиняються. Перейди до відновлення тяжкої рани → 06.", "safe"], ["Ні · перевір CON щогодини", "Успіх → ще година для допомоги. Провал → знову Dying, повернись до 03.", "warn"]],
		["Лікування звичайних поранень • можна поєднувати", ["First Aid · протягом години", "Успіх → +1 HP. Одне застосування до цих ушкоджень."], ["Medicine · у день поранення", "Успіх → +1D3 HP. Пізніше потрібен складний успіх. Одне застосування до цих ушкоджень."]],
		["Відновлення • чи є Major Wound?", ["Ні · щодня", "Відновлюй 1 HP на день до максимуму.", "safe"], ["Так · щотижня перевір CON", "Провал → 0 HP відновлено. Успіх → +1D3 HP. Extreme → +2D3 HP. Зніми тяжку рану за Extreme або при відновленні до ½ максимуму чи більше.", "warn"], ["Умови відновлення", "Бонусний кубик за догляд або комфортні умови. Штрафний кубик за погані умови або критичний провал лікаря."]],
	] : [
		["Compare one hit after armor against maximum HP", ["Below half", "Subtract damage. Keep any existing major wound. → 02"], ["At least half but below maximum", "Mark a major wound. Fall prone. If HP remain, roll CON. Failure → unconscious. → 02", "warn"], ["Maximum or more", "Instant death. No stabilization possible.", "danger"]],
		["How many HP remain?", ["Above zero", "Treatment → 05. Check for a major wound.", "safe"], ["0 HP · no major wound", "Unconscious. Continue to treatment → 05."], ["0 HP · major wound", "Unconscious and dying. First Aid required ↓", "danger"]],
		["Dying • did First Aid succeed?", ["Yes · temporarily stable", "Gain 1 temporary HP. Stop round-by-round checks. Medicine needed → 04.", "safe"], ["No · roll CON", "At the end of the round after falling unconscious and each round thereafter. Success → repeat 03. Failure → death.", "danger"]],
		["Stabilized • did Medicine succeed?", ["Yes · stable", "Stop hourly checks. Continue to major wound recovery → 06.", "safe"], ["No · roll CON hourly", "Success → another hour for treatment. Failure → back to dying at 03.", "warn"]],
		["Ordinary treatment • both can apply", ["First Aid · within an hour", "Success → +1 HP. Apply once to this set of injuries."], ["Medicine · same day", "Success → +1D3 HP. Later treatment needs a Hard success. Apply once to this set of injuries."]],
		["Recovery • major wound present?", ["No · daily", "Regain 1 HP per day up to maximum.", "safe"], ["Yes · weekly CON", "Failure → no healing. Success → +1D3 HP. Extreme → +2D3 HP. Clear the wound on Extreme or when restored to at least half maximum HP.", "warn"], ["Recovery conditions", "Bonus die for medical care or comfortable surroundings. Penalty die for poor conditions or a doctor’s fumble."]],
	];
}

export default function CocFlowcharts({uk, healing}:{uk:boolean; healing:boolean}) {
	return <div className="CocFlow" tabIndex={0}>
		{(healing ? damage(uk) : combat(uk)).map(([question,...options],i)=>
			<section key={question}>
				<h3><span>{String(i+1).padStart(2,"0")}</span>{question}</h3>
				<div className="CocFlow__fork">
					{options.map(([title,detail,tone])=>
						<div className="CocFlow__branch" data-tone={tone} key={title}>
							<strong>{title}</strong>{detail}
						</div>)}
				</div>
			</section>)}
	</div>;
}
