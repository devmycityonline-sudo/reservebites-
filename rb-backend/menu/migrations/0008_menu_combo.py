from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('menu', '0007_repair_cross_branch_menu_items'),
    ]

    operations = [
        migrations.AddField(
            model_name='menuitem',
            name='item_type',
            field=models.CharField(
                choices=[('standard', 'Standard'), ('combo', 'Combo')],
                default='standard',
                max_length=20,
            ),
        ),
        migrations.CreateModel(
            name='MenuComboComponent',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('quantity', models.PositiveIntegerField(default=1)),
                ('sort_order', models.PositiveIntegerField(default=0)),
                ('combo_item', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='combo_components',
                    to='menu.menuitem',
                )),
                ('component_item', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='included_in_combos',
                    to='menu.menuitem',
                )),
                ('variant', models.ForeignKey(
                    blank=True,
                    null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name='combo_component_links',
                    to='menu.menuitemvariant',
                )),
            ],
            options={
                'db_table': 'menu_combo_components',
                'ordering': ['sort_order', 'id'],
            },
        ),
    ]
