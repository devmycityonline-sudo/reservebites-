from django.db import migrations, models


def backfill_draft_step_fields(apps, schema_editor):
    RestaurantDraft = apps.get_model('rb', 'RestaurantDraft')
    for draft in RestaurantDraft.objects.all().iterator():
        data = draft.data or {}
        step = data.get('step')
        completed = data.get('completed')
        update_fields = []
        if isinstance(step, int) and step >= 1:
            draft.current_step = step
            update_fields.append('current_step')
        if isinstance(completed, list):
            draft.completed_steps = completed
            update_fields.append('completed_steps')
        if update_fields:
            draft.save(update_fields=update_fields)


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0046_orderitem_kitchen_status'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurantdraft',
            name='current_step',
            field=models.IntegerField(default=1),
        ),
        migrations.AddField(
            model_name='restaurantdraft',
            name='completed_steps',
            field=models.JSONField(default=list),
        ),
        migrations.RunPython(backfill_draft_step_fields, migrations.RunPython.noop),
    ]
