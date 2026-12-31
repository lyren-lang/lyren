# A place that gets where it should

[Temporal logic](../../../../lyren/std/proof/temporal/README.md)

A message is sent over a network that may fail. After three failures it is lost. This example shows what the type of a place says today, what it leaves out, and that the rules for `AF` prove the rest.

| File | Changes | Type of the place | Proof | Prints |
| --- | --- | --- | --- | --- |
| [retry.lyr](retry.lyr) | | Accepts it | [model.lyr](model.lyr) | `1213121` |
| [stays.lyr](stays.lyr) | A failure does not use up a try | Refuses it | | |
| [idle.lyr](idle.lyr) | The last failure is forgotten | Accepts it | Refused, see [idle_model.lyr](idle_model.lyr) | `91213121` |

Each digit stands for one way in which the network can answer three times. It is the number of steps until the message was sent, 0 if it is lost (a 0 in front is not printed), and 9 if neither holds. So the 9 is a run in which the program ended and the place did not get anywhere.

[model.lyr](model.lyr) proves for each number of tries and each network:

- `keeps_table`: a step of the program is one that the type of the place allows, or none.
- `settles`: the system gets to `sent` or `lost`, by the rule `repeat`.
- `deliver_settles`: so does the loop of the program.

`same_as_program` computes `1213121` with the model. The model is written by hand, since the two dialects share no modules. That it is the program is not proved. The number compares the two from two tries left, for all eight ways to answer.
