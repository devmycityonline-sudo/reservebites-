from django.db import migrations, models


def migrate_legacy_addresses(apps, schema_editor):
    CustomerAddress = apps.get_model('rb', 'CustomerAddress')
    for address in CustomerAddress.objects.all():
        legacy_line = getattr(address, 'address_line', '') or ''
        address.house_no = legacy_line[:100] if legacy_line else '-'
        address.building = legacy_line[:200] if legacy_line else ''
        address.area = address.city or 'Area'
        if not address.city:
            address.city = 'City'
        if not address.state:
            address.state = 'State'
        pincode = (address.pincode or '').strip()
        if len(pincode) == 6 and pincode.isdigit():
            address.pincode = pincode
        else:
            address.pincode = '000000'
        label = (address.label or 'home').lower()
        if label not in ('home', 'work', 'other'):
            label = 'other'
        address.label = label
        address.save()


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0005_customeraddress_customerprofile'),
    ]

    operations = [
        migrations.AddField(
            model_name='customeraddress',
            name='area',
            field=models.CharField(default='Area', max_length=200),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name='customeraddress',
            name='building',
            field=models.CharField(blank=True, default='', max_length=200),
        ),
        migrations.AddField(
            model_name='customeraddress',
            name='floor',
            field=models.CharField(blank=True, default='', max_length=50),
        ),
        migrations.AddField(
            model_name='customeraddress',
            name='house_no',
            field=models.CharField(default='-', max_length=100),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name='customeraddress',
            name='landmark',
            field=models.CharField(blank=True, default='', max_length=200),
        ),
        migrations.AddField(
            model_name='customeraddress',
            name='latitude',
            field=models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True),
        ),
        migrations.AddField(
            model_name='customeraddress',
            name='longitude',
            field=models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True),
        ),
        migrations.RunPython(migrate_legacy_addresses, migrations.RunPython.noop),
        migrations.RemoveField(
            model_name='customeraddress',
            name='address_line',
        ),
        migrations.AlterField(
            model_name='customeraddress',
            name='city',
            field=models.CharField(max_length=100),
        ),
        migrations.AlterField(
            model_name='customeraddress',
            name='label',
            field=models.CharField(
                choices=[('home', 'Home'), ('work', 'Work'), ('other', 'Other')],
                default='home',
                max_length=10,
            ),
        ),
        migrations.AlterField(
            model_name='customeraddress',
            name='pincode',
            field=models.CharField(max_length=6),
        ),
        migrations.AlterField(
            model_name='customeraddress',
            name='state',
            field=models.CharField(max_length=100),
        ),
    ]
